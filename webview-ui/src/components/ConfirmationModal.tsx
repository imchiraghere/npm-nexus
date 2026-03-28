interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDanger = false,
  onConfirm,
  onCancel
}: ConfirmationModalProps) {
  if (!isOpen) return null;

  return (
    <div className="loading-overlay" style={{ alignItems: 'center' }}>
      <div 
        className="glass-panel" 
        style={{ 
          maxWidth: '400px', 
          width: '100%', 
          padding: '24px', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '16px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          animation: 'slideUp 0.2s ease-out forwards'
        }}
      >
        <h3 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>{title}</h3>
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{message}</div>
        
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
          <button 
            className="glass-button" 
            onClick={onCancel}
            style={{ padding: '8px 16px' }}
          >
            {cancelText}
          </button>
          <button 
            className={`glass-button ${isDanger ? 'danger' : 'primary'}`} 
            onClick={() => {
              onConfirm();
              onCancel();
            }}
            style={{ padding: '8px 16px' }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
