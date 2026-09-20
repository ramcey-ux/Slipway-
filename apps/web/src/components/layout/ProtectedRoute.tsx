import { Navigate } from 'react-router-dom';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { LoadingState } from '../ui/States';
import { AppShell } from './AppShell';

export function ProtectedRoute() {
  const { isLoading, isError } = useCurrentUser();

  if (isLoading) return <LoadingState label="Loading Slipways ERP..." />;
  if (isError) return <Navigate to="/login" replace />;

  return <AppShell />;
}
