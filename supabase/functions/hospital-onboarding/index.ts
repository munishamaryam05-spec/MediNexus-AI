// Supabase Edge Function: hospital-onboarding
// 1. action = 'submit': Public hospital/clinic registration intake with server-side validation,
//    duplicate prevention across hospitals & onboarding applications, 'pending' (Pending Approval) status,
//    and audit logging.
// 2. action = 'review': Central Network Administrator-only review workflow (approve/reject/info_required/under_review/suspend).
//    On approval, activates the hospital and securely invites its first hospital_admin via auth.admin.inviteUserByEmail.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Server configuration incomplete.' }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const payload = await req.json();
    const action = String(payload?.action || '').trim();

    if (action === 'submit') {
      const facilityType = payload?.facilityType === 'clinic' ? 'clinic' : 'hospital';
      const hospitalName = String(payload?.name || payload?.hospitalName || '').trim();
      const rawCode = String(payload?.code || payload?.facilityCode || '').trim().toUpperCase();
      const licenseNumber = String(payload?.licenseNumber || '').trim();
      const facilityCategory = String(payload?.category || payload?.facilityCategory || (facilityType === 'clinic' ? 'Clinic' : 'General Hospital')).trim();
      const address = String(payload?.address || '').trim();
      const city = String(payload?.city || '').trim();
      const state = String(payload?.state || '').trim();
      const region = String(payload?.region || 'Central').trim();
      const contactPersonName = String(payload?.adminName || payload?.contactPersonName || '').trim();
      const officialEmail = String(payload?.adminEmail || payload?.officialEmail || '').trim().toLowerCase();
      const phoneNumber = String(payload?.contactPhone || payload?.phoneNumber || '').trim();
      const rawBedCapacity = Number.isFinite(Number(payload?.bedCapacity)) ? Math.round(Number(payload.bedCapacity)) : (facilityType === 'clinic' ? 20 : 100);
      const safeHospitalBedCapacity = Math.max(1, rawBedCapacity);
      const icuBeds = Number.isFinite(Number(payload?.icuBeds)) ? Math.max(0, Math.round(Number(payload.icuBeds))) : 0;

      if (!hospitalName || hospitalName.length < 3) {
        return jsonResponse({ error: 'Hospital or clinic name must be at least 3 characters.' }, 400);
      }
      if (!licenseNumber || licenseNumber.length < 4) {
        return jsonResponse({ error: 'Valid registration / licence number is required.' }, 400);
      }
      if (!address || !city || !state) {
        return jsonResponse({ error: 'Complete address, city, and state are required.' }, 400);
      }
      if (!contactPersonName || contactPersonName.length < 2) {
        return jsonResponse({ error: 'Contact person / administrator name is required.' }, 400);
      }
      if (!isValidEmail(officialEmail)) {
        return jsonResponse({ error: 'A valid official email address is required.' }, 400);
      }
      if (!isValidPhone(phoneNumber)) {
        return jsonResponse({ error: 'A valid contact phone number (7-15 digits) is required.' }, 400);
      }

      const facilityCode = rawCode || `${facilityType === 'clinic' ? 'CLN' : 'HSP'}-${Date.now().toString().slice(-4)}`;

      // Duplicate prevention across existing hospitals
      const { data: existingHospitals, error: hospCheckError } = await adminClient
        .from('hospitals')
        .select('id, name, code, license_number, status')
        .or(`code.ilike.${facilityCode},license_number.ilike.${licenseNumber}`);

      if (hospCheckError) {
        return jsonResponse({ error: 'Failed to validate duplicate hospital records.' }, 500);
      }

      if (existingHospitals && existingHospitals.length > 0) {
        return jsonResponse({
          error: `A facility with code "${existingHospitals[0].code}" or licence "${existingHospitals[0].license_number}" already exists (${existingHospitals[0].name}).`,
        }, 409);
      }

      // Duplicate prevention across onboarding applications
      const { data: existingApps, error: appCheckError } = await adminClient
        .from('hospital_onboarding_applications')
        .select('id, hospital_name, facility_code, license_number, status')
        .in('status', ['pending', 'under_review', 'info_required', 'approved'])
        .or(`facility_code.ilike.${facilityCode},license_number.ilike.${licenseNumber}`);

      if (appCheckError) {
        return jsonResponse({ error: 'Failed to validate duplicate onboarding applications.' }, 500);
      }

      if (existingApps && existingApps.length > 0) {
        return jsonResponse({
          error: `An onboarding application for "${existingApps[0].hospital_name}" with this facility code or licence is already ${existingApps[0].status}.`,
        }, 409);
      }

      // Create hospital row in Pending Approval ('pending') status — no access granted until approved
      const { data: insertedHospital, error: hospInsertErr } = await adminClient
        .from('hospitals')
        .insert({
          code: facilityCode,
          name: hospitalName,
          city,
          state,
          region,
          bed_capacity: safeHospitalBedCapacity,
          icu_beds: icuBeds,
          contact_email: officialEmail,
          contact_phone: phoneNumber,
          license_number: licenseNumber,
          status: 'pending',
          notes: `${facilityType.toUpperCase()} (${facilityCategory}) | Address: ${address} | Primary Contact: ${contactPersonName}`,
        })
        .select('*')
        .single();

      if (hospInsertErr || !insertedHospital) {
        return jsonResponse({ error: hospInsertErr?.message || 'Failed to create pending hospital record.' }, 500);
      }

      // Create structured application record linked to the pending hospital
      const { data: insertedApp, error: appInsertErr } = await adminClient
        .from('hospital_onboarding_applications')
        .insert({
          facility_type: facilityType,
          hospital_name: hospitalName,
          facility_code: facilityCode,
          license_number: licenseNumber,
          facility_category: facilityCategory,
          address,
          city,
          state,
          contact_person_name: contactPersonName,
          official_email: officialEmail,
          phone_number: phoneNumber,
          bed_capacity: facilityType === 'clinic' ? 0 : safeHospitalBedCapacity,
          status: 'pending',
          approved_hospital_id: insertedHospital.id,
        })
        .select('*')
        .single();

      if (appInsertErr) {
        await adminClient.from('hospitals').delete().eq('id', insertedHospital.id);
        return jsonResponse({ error: appInsertErr.message || 'Failed to save onboarding application.' }, 500);
      }

      await adminClient.from('audit_logs').insert({
        hospital_id: insertedHospital.id,
        user_id: null,
        user_role: 'public_applicant',
        action: 'FACILITY_REGISTRATION_SUBMITTED',
        entity_type: 'hospital_onboarding_application',
        entity_id: insertedApp.id,
        previous_value: 'none',
        new_value: 'pending',
        reason: `${facilityType === 'clinic' ? 'Clinic' : 'Hospital'} "${hospitalName}" (${facilityCode}, Licence ${licenseNumber}) submitted by ${contactPersonName} for Central Network Admin approval.`,
      });

      return jsonResponse({
        success: true,
        status: 'pending',
        statusLabel: 'Pending Approval',
        applicationId: insertedApp.id,
        hospitalId: insertedHospital.id,
        hospital: insertedHospital,
      }, 201);
    }

    async function requireCentralAdmin() {
      const authHeader = req.headers.get('Authorization');
      if (!authHeader?.startsWith('Bearer ')) {
        return { errorResponse: jsonResponse({ error: 'Authentication required for administrator onboarding actions.' }, 401) };
      }

      const authClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData, error: userErr } = await authClient.auth.getUser();
      if (userErr || !userData?.user) {
        return { errorResponse: jsonResponse({ error: 'Invalid or expired authentication session.' }, 401) };
      }

      const callerId = userData.user.id;
      const { data: callerProfile } = await adminClient
        .from('profiles')
        .select('id, full_name, role, is_active')
        .eq('id', callerId)
        .maybeSingle();

      const { data: adminRecord } = await adminClient
        .from('platform_admins')
        .select('user_id, clearance_level')
        .eq('user_id', callerId)
        .maybeSingle();

      if (!callerProfile?.is_active || !adminRecord?.user_id) {
        return { errorResponse: jsonResponse({ error: 'Only active Central Network Administrators may perform this action.' }, 403) };
      }

      return { callerId };
    }

    async function inviteFirstHospitalAdmin(
      hospitalId: string,
      targetEmail: string,
      targetAdminName: string,
    ): Promise<{
      invitationStatus: 'sent' | 'failed' | 'already_exists' | 'not_applicable';
      invitedAdminUserId: string | null;
      invitationMessage: string;
      invitationError: string | null;
    }> {
      if (!isValidEmail(targetEmail)) {
        return {
          invitationStatus: 'not_applicable',
          invitedAdminUserId: null,
          invitationMessage: 'No valid administrator email available for invitation.',
          invitationError: null,
        };
      }

      // Duplicate-account guard: check existing profile before sending invite
      const { data: existingProfile } = await adminClient
        .from('profiles')
        .select('id, hospital_id, role, is_active')
        .eq('email', targetEmail)
        .maybeSingle();

      if (existingProfile) {
        if (existingProfile.hospital_id && existingProfile.hospital_id !== hospitalId) {
          return {
            invitationStatus: 'already_exists',
            invitedAdminUserId: null,
            invitationMessage: `Invitation blocked: ${targetEmail} is already assigned to another facility.`,
            invitationError: 'Email already belongs to another hospital profile.',
          };
        }

        await adminClient.from('hospital_memberships').upsert({
          hospital_id: hospitalId,
          user_id: existingProfile.id,
          role: 'hospital_admin',
          is_primary: true,
        }, { onConflict: 'hospital_id,user_id' });

        return {
          invitationStatus: 'already_exists',
          invitedAdminUserId: existingProfile.id,
          invitationMessage: `Administrator account (${targetEmail}) is already provisioned for this hospital.`,
          invitationError: null,
        };
      }

      const { data: inviteData, error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(
        targetEmail,
        {
          data: {
            full_name: targetAdminName,
            role: 'hospital_admin',
            hospital_id: hospitalId,
          },
        },
      );

      if (inviteData?.user?.id) {
        const invitedAdminUserId = inviteData.user.id;
        await adminClient.from('profiles').upsert({
          id: invitedAdminUserId,
          email: targetEmail,
          full_name: targetAdminName,
          role: 'hospital_admin',
          hospital_id: hospitalId,
          is_active: true,
        });
        await adminClient.from('hospital_memberships').upsert({
          hospital_id: hospitalId,
          user_id: invitedAdminUserId,
          role: 'hospital_admin',
          is_primary: true,
        }, { onConflict: 'hospital_id,user_id' });

        return {
          invitationStatus: 'sent',
          invitedAdminUserId,
          invitationMessage: `Invitation email dispatched to ${targetEmail}.`,
          invitationError: null,
        };
      }

      return {
        invitationStatus: 'failed',
        invitedAdminUserId: null,
        invitationMessage: `Hospital approved/active, but administrator invitation failed: ${inviteErr?.message || 'Unknown email delivery error'}.`,
        invitationError: inviteErr?.message || 'Unknown email delivery error',
      };
    }

    if (action === 'review') {
      const authResult = await requireCentralAdmin();
      if ('errorResponse' in authResult) return authResult.errorResponse;
      const { callerId } = authResult;

      const hospitalId = String(payload?.hospitalId || '').trim();
      const decision = String(payload?.decision || '').trim();
      const notes = String(payload?.notes || '').trim();

      if (!hospitalId || !['approve', 'reject', 'info_required', 'under_review', 'suspend'].includes(decision)) {
        return jsonResponse({ error: 'Valid hospitalId and review decision are required.' }, 400);
      }

      const { data: hospitalRow, error: hospErr } = await adminClient
        .from('hospitals')
        .select('*')
        .eq('id', hospitalId)
        .maybeSingle();

      if (hospErr || !hospitalRow) {
        return jsonResponse({ error: 'Target hospital/clinic record not found.' }, 404);
      }

      const { data: appRow } = await adminClient
        .from('hospital_onboarding_applications')
        .select('*')
        .eq('approved_hospital_id', hospitalId)
        .maybeSingle();

      // hospitals.status CHECK allows ('pending', 'active', 'suspended')
      const nextHospitalStatus =
        decision === 'approve'
          ? 'active'
          : decision === 'reject' || decision === 'suspend'
            ? 'suspended'
            : 'pending';

      const { error: updateHospErr } = await adminClient
        .from('hospitals')
        .update({
          status: nextHospitalStatus,
          ...(notes ? { notes: `[${decision.toUpperCase()}] ${notes}` } : {}),
        })
        .eq('id', hospitalId);

      if (updateHospErr) {
        return jsonResponse({ error: `Failed to update hospital status: ${updateHospErr.message}` }, 500);
      }

      const targetEmail = String(appRow?.official_email || hospitalRow.contact_email || '').trim().toLowerCase();
      const targetAdminName = String(appRow?.contact_person_name || `${hospitalRow.name} Administrator`).trim();

      const inviteOutcome = decision === 'approve'
        ? await inviteFirstHospitalAdmin(hospitalId, targetEmail, targetAdminName)
        : {
            invitationStatus: 'not_applicable' as const,
            invitedAdminUserId: null,
            invitationMessage: '',
            invitationError: null,
          };

      const appStatus =
        decision === 'approve'
          ? 'approved'
          : decision === 'reject'
            ? 'rejected'
            : decision === 'suspend'
              ? 'approved'
              : decision;

      const { error: appUpdateErr } = await adminClient
        .from('hospital_onboarding_applications')
        .update({
          status: appStatus,
          review_notes: notes || null,
          reviewed_by: callerId,
          reviewed_at: new Date().toISOString(),
          ...(inviteOutcome.invitedAdminUserId
            ? { invited_admin_user_id: inviteOutcome.invitedAdminUserId, invited_at: new Date().toISOString() }
            : {}),
        })
        .eq('approved_hospital_id', hospitalId);

      if (appUpdateErr) {
        return jsonResponse({ error: `Hospital updated, but failed to update application record: ${appUpdateErr.message}` }, 500);
      }

      const actionName =
        decision === 'approve'
          ? 'FACILITY_APPROVE_ACTIVATE'
          : decision === 'reject'
            ? 'FACILITY_REJECT'
            : decision === 'info_required'
              ? 'FACILITY_INFO_REQUEST'
              : decision === 'suspend'
                ? 'FACILITY_SUSPEND'
                : 'FACILITY_REVIEW_UPDATED';

      await adminClient.from('audit_logs').insert({
        hospital_id: hospitalId,
        user_id: callerId,
        user_role: 'central_admin',
        action: actionName,
        entity_type: 'hospital',
        entity_id: hospitalId,
        previous_value: hospitalRow.status,
        new_value: appStatus,
        reason: `${hospitalRow.name} review decision: ${decision}.${notes ? ` Remarks: ${notes}` : ''}${inviteOutcome.invitationMessage ? ` ${inviteOutcome.invitationMessage}` : ''}`,
      });

      if (decision === 'approve' && inviteOutcome.invitationStatus === 'failed') {
        await adminClient.from('audit_logs').insert({
          hospital_id: hospitalId,
          user_id: callerId,
          user_role: 'central_admin',
          action: 'FACILITY_ADMIN_INVITE_FAILED',
          entity_type: 'hospital_onboarding_application',
          entity_id: appRow?.id || hospitalId,
          previous_value: 'approved',
          new_value: 'invite_failed',
          reason: `First-admin invite to ${targetEmail} failed: ${inviteOutcome.invitationError}`,
        });
      }

      return jsonResponse({
        success: true,
        hospitalId,
        hospitalApproved: decision === 'approve',
        status: nextHospitalStatus,
        applicationStatus: appStatus,
        invitationStatus: inviteOutcome.invitationStatus,
        invitedAdminUserId: inviteOutcome.invitedAdminUserId,
        invitationMessage: inviteOutcome.invitationMessage,
        invitationError: inviteOutcome.invitationError,
      });
    }

    if (action === 'retry_invite') {
      const authResult = await requireCentralAdmin();
      if ('errorResponse' in authResult) return authResult.errorResponse;
      const { callerId } = authResult;

      const hospitalId = String(payload?.hospitalId || '').trim();
      if (!hospitalId) {
        return jsonResponse({ error: 'Valid hospitalId is required to retry administrator invitation.' }, 400);
      }

      const { data: hospitalRow, error: hospErr } = await adminClient
        .from('hospitals')
        .select('*')
        .eq('id', hospitalId)
        .maybeSingle();

      if (hospErr || !hospitalRow) {
        return jsonResponse({ error: 'Target hospital/clinic record not found.' }, 404);
      }

      if (hospitalRow.status !== 'active') {
        return jsonResponse({
          error: 'Hospital must be approved and active before inviting a Hospital Administrator.',
        }, 409);
      }

      const { data: appRow } = await adminClient
        .from('hospital_onboarding_applications')
        .select('*')
        .eq('approved_hospital_id', hospitalId)
        .maybeSingle();

      const overrideEmail = String(payload?.adminEmail || '').trim().toLowerCase();
      const targetEmail = isValidEmail(overrideEmail)
        ? overrideEmail
        : String(appRow?.official_email || hospitalRow.contact_email || '').trim().toLowerCase();
      const targetAdminName = String(payload?.adminName || appRow?.contact_person_name || `${hospitalRow.name} Administrator`).trim();

      const inviteOutcome = await inviteFirstHospitalAdmin(hospitalId, targetEmail, targetAdminName);

      if (inviteOutcome.invitedAdminUserId && appRow?.id) {
        await adminClient
          .from('hospital_onboarding_applications')
          .update({
            invited_admin_user_id: inviteOutcome.invitedAdminUserId,
            invited_at: new Date().toISOString(),
          })
          .eq('id', appRow.id);
      }

      await adminClient.from('audit_logs').insert({
        hospital_id: hospitalId,
        user_id: callerId,
        user_role: 'central_admin',
        action: 'FACILITY_ADMIN_INVITE_RETRIED',
        entity_type: 'hospital_onboarding_application',
        entity_id: appRow?.id || hospitalId,
        previous_value: 'retry_requested',
        new_value: inviteOutcome.invitationStatus,
        reason: `${inviteOutcome.invitationMessage}`,
      });

      return jsonResponse({
        success: inviteOutcome.invitationStatus !== 'failed',
        hospitalId,
        hospitalApproved: true,
        status: hospitalRow.status,
        invitationStatus: inviteOutcome.invitationStatus,
        invitedAdminUserId: inviteOutcome.invitedAdminUserId,
        invitationMessage: inviteOutcome.invitationMessage,
        invitationError: inviteOutcome.invitationError,
      }, inviteOutcome.invitationStatus === 'failed' ? 502 : 200);
    }

    return jsonResponse({ error: 'Unsupported onboarding action.' }, 400);
  } catch (err) {
    return jsonResponse({
      error: err instanceof Error ? err.message : 'Unexpected onboarding server error.',
    }, 500);
  }
});
