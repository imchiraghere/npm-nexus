import { useEffect, useState } from 'react';

interface ToastNotificationProps {
  message: string;
  type: 'success' | 'error' | 'info';
  onClose: () => void;
  duration?: number;
}

export function ToastNotification({ message, type, onClose, duration = 3000 }: ToastNotificationProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(onClose, 300); // Wait for transition
    }, duration);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration]);

  const bgColor = type === 'success' ? 'rgba(16, 185, 129, 0.9)' :
                  type === 'error' ? 'rgba(239, 68, 68, 0.9)' :
                  'rgba(6, 182, 212, 0.9)';

  const icon = type === 'success' ? '✅' :
               type === 'error' ? '❌' :
               'ℹ️';

  return (
    <div style={{
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      background: bgColor,
      color: 'white',
      padding: '12px 20px',
      borderRadius: '8px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      fontSize: '14px',
      fontWeight: 500,
      opacity: visible ? 1 : 0,
      transform: visible ? 'translateY(0)' : 'translateY(20px)',
      transition: 'opacity 0.3s ease, transform 0.3s ease',
      zIndex: 9999,
      backdropFilter: 'blur(8px)',
    }}>
      <span style={{ fontSize: '16px' }}>{icon}</span>
      {message}
    </div>
  );
}
