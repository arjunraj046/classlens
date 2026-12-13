import { createContext, useCallback, useContext, useMemo, useState } from 'react';

// Holds the login token (JWT). It is kept only in memory: refreshing the page asks
// for the password again, and Lock forgets the token.

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [token, setToken] = useState(null);
  const [authMessage, setAuthMessage] = useState(null);

  const signIn = useCallback((newToken) => {
    setToken(newToken);
    setAuthMessage(null);
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setAuthMessage(null);
  }, []);

  // Call when the server answers 401 (token missing or expired): go back to the password screen.
  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setAuthMessage('Your session has expired. Please enter the password again.');
  }, []);

  const value = useMemo(
    () => ({
      token,
      unlocked: token !== null,
      authMessage,
      signIn,
      signOut,
      handleUnauthorized,
    }),
    [token, authMessage, signIn, signOut, handleUnauthorized],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  return useContext(AppContext);
}
