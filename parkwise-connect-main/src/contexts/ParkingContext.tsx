import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { toast } from 'sonner';
import { ParkingArea, ParkingSlot, Booking, Feedback, AppNotification } from '@/types/parking';
import { initialAreas, initialSlots } from '@/data/mockData';

interface ParkingContextType {
  areas: ParkingArea[];
  slots: ParkingSlot[];
  bookings: Booking[];
  feedbacks: Feedback[];
  notifications: AppNotification[];
  addArea: (area: Omit<ParkingArea, 'id'>) => void;
  deleteArea: (id: string) => void;
  addSlot: (slot: Omit<ParkingSlot, 'id'>) => void;
  deleteSlot: (id: string) => void;
  createBooking: (b: { userId: string; userName: string; userEmail: string; slotId: string; slotLabel: string; areaId: string; areaName: string; startTime: string; endTime: string }) => boolean;
  cancelBooking: (bookingId: string, cancelledBy: 'user' | 'admin') => void;
  getSlotBookings: (slotId: string) => Booking[];
  isSlotAvailable: (slotId: string, start: string, end: string) => boolean;
  submitFeedback: (fb: { userId: string; userName: string; userEmail: string; message: string }) => void;
  respondFeedback: (id: string, response: string) => void;
  markNotificationRead: (id: string) => void;
  getAreaSlots: (areaId: string) => ParkingSlot[];
  getAreaAvailability: (areaId: string) => { total: number; available: number };
}

const ParkingContext = createContext<ParkingContextType | null>(null);

const load = <T,>(key: string, fallback: T): T => {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved) : fallback;
};

export const ParkingProvider = ({ children }: { children: ReactNode }) => {
  const [areas, setAreas] = useState<ParkingArea[]>(() => load('pk_areas', initialAreas));
  const [slots, setSlots] = useState<ParkingSlot[]>(() => load('pk_slots', initialSlots));
  const [bookings, setBookings] = useState<Booking[]>(() => load('pk_bookings', []));
  const [feedbacks, setFeedbacks] = useState<Feedback[]>(() => load('pk_feedbacks', []));
  const [notifications, setNotifications] = useState<AppNotification[]>(() => load('pk_notifications', []));

  useEffect(() => { localStorage.setItem('pk_areas', JSON.stringify(areas)); }, [areas]);
  useEffect(() => { localStorage.setItem('pk_slots', JSON.stringify(slots)); }, [slots]);
  useEffect(() => { localStorage.setItem('pk_bookings', JSON.stringify(bookings)); }, [bookings]);
  useEffect(() => { localStorage.setItem('pk_feedbacks', JSON.stringify(feedbacks)); }, [feedbacks]);
  useEffect(() => { localStorage.setItem('pk_notifications', JSON.stringify(notifications)); }, [notifications]);

  const addNotification = useCallback((n: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
    const notif: AppNotification = { ...n, id: crypto.randomUUID(), read: false, createdAt: new Date().toISOString() };
    setNotifications(prev => [notif, ...prev]);
  }, []);

  const addArea = useCallback((area: Omit<ParkingArea, 'id'>) => {
    setAreas(prev => [...prev, { ...area, id: crypto.randomUUID() }]);
    toast.success('Parking area added');
  }, []);

  const deleteArea = useCallback((id: string) => {
    setAreas(prev => prev.filter(a => a.id !== id));
    setSlots(prev => prev.filter(s => s.areaId !== id));
    toast.success('Parking area deleted');
  }, []);

  const addSlot = useCallback((slot: Omit<ParkingSlot, 'id'>) => {
    setSlots(prev => [...prev, { ...slot, id: crypto.randomUUID() }]);
    toast.success('Slot added');
  }, []);

  const deleteSlot = useCallback((id: string) => {
    setSlots(prev => prev.filter(s => s.id !== id));
    toast.success('Slot deleted');
  }, []);

  const getSlotBookings = useCallback((slotId: string) => {
    return bookings.filter(b => b.slotId === slotId && b.status === 'booked');
  }, [bookings]);

  const isSlotAvailable = useCallback((slotId: string, start: string, end: string) => {
    const startDate = new Date(start).getTime();
    const endDate = new Date(end).getTime();
    return !bookings.some(b =>
      b.slotId === slotId && b.status === 'booked' &&
      new Date(b.startTime).getTime() < endDate && new Date(b.endTime).getTime() > startDate
    );
  }, [bookings]);

  const createBooking = useCallback((b: { userId: string; userName: string; userEmail: string; slotId: string; slotLabel: string; areaId: string; areaName: string; startTime: string; endTime: string }) => {
    if (!isSlotAvailable(b.slotId, b.startTime, b.endTime)) {
      toast.error('Slot not available for this time!');
      return false;
    }
    const ref = `BK-${Date.now().toString(36).toUpperCase()}`;
    const booking: Booking = {
      ...b, id: crypto.randomUUID(), status: 'booked', referenceCode: ref, createdAt: new Date().toISOString(),
    };
    setBookings(prev => [booking, ...prev]);
    addNotification({ userId: 'admin-1', message: `New booking by ${b.userName}: ${b.slotLabel} at ${b.areaName}`, type: 'booking' });
    toast.success(`Booked! Ref: ${ref}`);
    return true;
  }, [isSlotAvailable, addNotification]);

  const cancelBooking = useCallback((bookingId: string, cancelledBy: 'user' | 'admin') => {
    setBookings(prev => prev.map(b => {
      if (b.id === bookingId && b.status === 'booked') {
        if (cancelledBy === 'admin') {
          addNotification({ userId: b.userId, message: `Admin cancelled your booking ${b.referenceCode} (${b.slotLabel} at ${b.areaName})`, type: 'cancellation' });
        } else {
          addNotification({ userId: 'admin-1', message: `User ${b.userName} cancelled booking ${b.referenceCode}`, type: 'cancellation' });
        }
        return { ...b, status: 'cancelled' as const };
      }
      return b;
    }));
    toast.success('Booking cancelled');
  }, [addNotification]);

  const submitFeedback = useCallback((fb: { userId: string; userName: string; userEmail: string; message: string }) => {
    const feedback: Feedback = { ...fb, id: crypto.randomUUID(), status: 'new', createdAt: new Date().toISOString() };
    setFeedbacks(prev => [feedback, ...prev]);
    addNotification({ userId: 'admin-1', message: `New feedback from ${fb.userName}`, type: 'system' });
    toast.success('Feedback submitted');
  }, [addNotification]);

  const respondFeedback = useCallback((id: string, response: string) => {
    setFeedbacks(prev => prev.map(f => {
      if (f.id === id) {
        addNotification({ userId: f.userId, message: `Admin responded to your feedback`, type: 'system' });
        return { ...f, status: 'responded' as const, response };
      }
      return f;
    }));
    toast.success('Response sent');
  }, [addNotification]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  const getAreaSlots = useCallback((areaId: string) => slots.filter(s => s.areaId === areaId), [slots]);

  const getAreaAvailability = useCallback((areaId: string) => {
    const areaSlots = slots.filter(s => s.areaId === areaId && s.status === 'active');
    const now = new Date().toISOString();
    const oneHourLater = new Date(Date.now() + 3600000).toISOString();
    const available = areaSlots.filter(s => isSlotAvailable(s.id, now, oneHourLater));
    return { total: areaSlots.length, available: available.length };
  }, [slots, isSlotAvailable]);

  return (
    <ParkingContext.Provider value={{ areas, slots, bookings, feedbacks, notifications, addArea, deleteArea, addSlot, deleteSlot, createBooking, cancelBooking, getSlotBookings, isSlotAvailable, submitFeedback, respondFeedback, markNotificationRead, getAreaSlots, getAreaAvailability }}>
      {children}
    </ParkingContext.Provider>
  );
};

export const useParking = () => {
  const ctx = useContext(ParkingContext);
  if (!ctx) throw new Error('useParking must be used within ParkingProvider');
  return ctx;
};
