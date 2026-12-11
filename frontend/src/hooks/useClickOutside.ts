import { useEffect, useRef } from 'react';

interface UseClickOutsideOptions {
  enabled?: boolean;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  closeOnEscape?: boolean;
}

export function useClickOutside<T extends HTMLElement = HTMLDivElement>({
  enabled = true,
  onClose,
  triggerRef,
  closeOnEscape = true,
}: UseClickOutsideOptions) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (!ref.current) return;

      // Clicked inside the container -> remain open
      if (ref.current.contains(target)) return;

      // Clicked trigger element itself -> let trigger toggle handler manage it
      if (triggerRef?.current && triggerRef.current.contains(target)) return;

      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (closeOnEscape && event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    if (closeOnEscape) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      if (closeOnEscape) {
        document.removeEventListener('keydown', handleKeyDown);
      }
    };
  }, [enabled, onClose, triggerRef, closeOnEscape]);

  return ref;
}
