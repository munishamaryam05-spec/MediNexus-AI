import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9]">
        <div className="text-sm font-medium text-[#142C49]">Verifying MediNexus AI session...</div>
      </div>
    );
  }

  if (!user || user.is_active === false) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const redirect = user.role === 'central_admin' ? '/admin/overview' : '/hospital/overview';
    return <Navigate to={redirect} replace />;
  }

  return <>{children}</>;
};
