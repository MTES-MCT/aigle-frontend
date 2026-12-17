import { AlertType } from '@/components/dsfr/Alert';
import React from 'react';

export interface Toast {
    id: number;
    type: AlertType;
    title: string;
    message?: React.ReactNode;
}

interface NotifyOptions {
    type?: AlertType;
    title: string;
    message?: React.ReactNode;
}

// errors stay until closed: the reader decides when they have read them
const AUTO_CLOSE_MS: Record<AlertType, number | null> = { info: 6000, success: 6000, warning: 10000, error: null };

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const dismiss = (id: number) => {
    toasts = toasts.filter((toast) => toast.id !== id);
    emit();
};

/** Feedback after an action whose own UI is gone (a modal closed, a background job started). */
export const notify = ({ type = 'success', title, message }: NotifyOptions) => {
    const id = nextId++;
    toasts = [...toasts, { id, type, title, message }];
    emit();
    const delay = AUTO_CLOSE_MS[type];
    if (delay) {
        window.setTimeout(() => dismiss(id), delay);
    }
};

export const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const getToasts = () => toasts;
