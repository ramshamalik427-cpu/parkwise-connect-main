import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { toast } from 'sonner';
import { User, StoredUser } from '@/types/parking';

interface AuthContextType {
  currentUser: User | null;
  isAuthenticated: boolean;
  pendingEmail: string | null;
  register: (name: string, email: string, password: string) => boolean;
  login: (email: string, password: string) => { success: boolean; isAdmin?: boolean };
  verifyOTP: (code: string) => boolean;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const ADMIN_EMAIL = 'admin@parking.com';
const ADMIN_PASSWORD = 'admin123';

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('pk_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState<string | null>(null);
  const [otpAttempts, setOtpAttempts] = useState(0);

  useEffect(() => {
    if (currentUser) localStorage.setItem('pk_user', JSON.stringify(currentUser));
    else localStorage.removeItem('pk_user');
  }, [currentUser]);

  const getUsers = (): StoredUser[] => JSON.parse(localStorage.getItem('pk_users') || '[]');
  const getBlocked = (): Record<string, number> => JSON.parse(localStorage.getItem('pk_blocked') || '{}');

  const register = useCallback((name: string, email: string, password: string): boolean => {
    const users = getUsers();
    if (users.find(u => u.email === email) || email === ADMIN_EMAIL) {
      toast.error('Email already registered!');
      return false;
    }
    users.push({
      id: crypto.randomUUID(),
      name, email, password,
      role: 'user',
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem('pk_users', JSON.stringify(users));

    // Admin notification for new user
    const notifs = JSON.parse(localStorage.getItem('pk_notifications') || '[]');
    notifs.push({
      id: crypto.randomUUID(),
      userId: 'admin-1',
      message: `New user registered: ${name} (${email})`,
      type: 'new_user',
      read: false,
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem('pk_notifications', JSON.stringify(notifs));

    toast.success('Registration successful! Please login.');
    return true;
  }, []);

  const login = useCallback((email: string, password: string) => {
    const blocked = getBlocked();
    if (blocked[email] && Date.now() - blocked[email] < 30 * 60 * 1000) {
      toast.error('This email is blocked. Try again after 30 minutes.');
      return { success: false };
    }

    // Admin - no OTP
    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      setCurrentUser({ id: 'admin-1', name: 'Admin', email: ADMIN_EMAIL, role: 'admin', createdAt: new Date().toISOString() });
      toast.success('Welcome Admin!');
      return { success: true, isAdmin: true };
    }

    const users = getUsers();
    const user = users.find(u => u.email === email && u.password === password);
    if (!user) {
      toast.error('Invalid email or password!');
      return { success: false };
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setOtpCode(code);
    setOtpAttempts(0);
    setPendingEmail(email);
    toast.info(`OTP sent to ${email}`, { duration: 8000 });
    toast(`Your OTP Code: ${code}`, { duration: 15000, description: `(Demo mode — in production this goes to ${email})` });
    return { success: true, isAdmin: false };
  }, []);

  const verifyOTP = useCallback((code: string): boolean => {
    if (code === otpCode) {
      const users = getUsers();
      const user = users.find(u => u.email === pendingEmail);
      if (user) {
        const { password, ...safe } = user;
        setCurrentUser(safe);
        setOtpCode(null);
        setPendingEmail(null);
        setOtpAttempts(0);
        toast.success('Login successful!');
        return true;
      }
    }

    const next = otpAttempts + 1;
    setOtpAttempts(next);

    if (next >= 3) {
      const blocked = getBlocked();
      blocked[pendingEmail!] = Date.now();
      localStorage.setItem('pk_blocked', JSON.stringify(blocked));
      toast.error('Too many failed attempts! Email blocked for 30 minutes.');
      setPendingEmail(null);
      setOtpCode(null);
      setOtpAttempts(0);
      return false;
    }

    toast.error(`Invalid OTP! ${3 - next} attempts remaining.`);
    return false;
  }, [otpCode, otpAttempts, pendingEmail]);

  const logout = useCallback(() => {
    setCurrentUser(null);
    setPendingEmail(null);
    setOtpCode(null);
    toast.success('Logged out');
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, isAuthenticated: !!currentUser, pendingEmail, register, login, verifyOTP, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
