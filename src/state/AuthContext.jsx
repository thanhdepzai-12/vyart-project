import { createContext, startTransition, useContext, useEffect, useRef, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);
const guest = { user: null, role: 'guest', loading: false, error: null };

export function AuthProvider({ children, initialProfile }) {
  const [session, setSession] = useState({ ...guest, loading: true });
  const version = useRef(0);
  const profileRequest = useRef(initialProfile);

  function accept(account) {
    version.current += 1;
    setSession(account ? { ...guest, user: account, role: account.role } : guest);
  }

  useEffect(() => {
    const start = version.current;
    let mounted = true;
    const expire = () => accept(null);
    window.addEventListener('myfcam:session-expired', expire);
    profileRequest.current ??= authService.profile();
    profileRequest.current
      .then(({ data }) => {
        if (mounted && version.current === start) accept(data);
      })
      .catch((error) => {
        if (mounted && version.current === start)
          setSession(error.status === 401 ? guest : { ...guest, error });
      });
    return () => {
      mounted = false;
      window.removeEventListener('myfcam:session-expired', expire);
    };
  }, []);

  async function logout(onSignedOut) {
    await authService.logout();
    if (!onSignedOut) {
      accept(null);
      return;
    }
    // Commit the destination and the signed-out session together on protected routes.
    startTransition(() => {
      accept(null);
      onSignedOut();
    });
  }

  return (
    <AuthContext.Provider value={{ ...session, logout, accept }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
