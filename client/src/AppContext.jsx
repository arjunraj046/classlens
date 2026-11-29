import { createContext, useCallback, useContext, useMemo, useState } from 'react';

// Holds the server config and the app password. The password is kept only in
// memory: refreshing the page asks for it again.

const AppContext = createContext(null);

export function AppProvider({ config, children }) {
  const [password, setPassword] = useState(null);
  const [authMessage, setAuthMessage] = useState(null);

  const signIn = useCallback((value) => {
    setPassword(value);
    setAuthMessage(null);
  }, []);

  const signOut = useCallback(() => {
    setPassword(null);
    setAuthMessage(null);
  }, []);

  // Call when the server answers 401: go back to the password screen.
  const handleUnauthorized = useCallback(() => {
    setPassword(null);
    setAuthMessage('Your password was not accepted. Please enter it again.');
  }, []);

  const value = useMemo(
    () => ({
      config,
      password,
      unlocked: !config.passwordRequired || password !== null,
      authMessage,
      signIn,
      signOut,
      handleUnauthorized,
    }),
    [config, password, authMessage, signIn, signOut, handleUnauthorized],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  return useContext(AppContext);
}
