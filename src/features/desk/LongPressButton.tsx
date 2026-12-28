import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react';
import { cn } from '../../lib/utils';

interface LongPressOptions {
  onLongPress: () => void;
  onClick?: (event: ReactMouseEvent<HTMLElement>) => void;
  /** Hold time in ms before the long press fires. */
  delay?: number;
  /** Moving the pointer further than this cancels the press (allows scrolling). */
  tolerance?: number;
  disabled?: boolean;
}

/**
 * Pointer-based long press that works with touch, pen and mouse.
 * Moving cancels the press (so lists and the horizontal desk can still scroll),
 * and the click that follows a fired long press is swallowed.
 */
export function useLongPress({
  onLongPress,
  onClick,
  delay = 560,
  tolerance = 12,
  disabled = false
}: LongPressOptions) {
  const [pressing, setPressing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const resetFiredTimerRef = useRef<number | null>(null);
  const blockCleanupRef = useRef<(() => void) | null>(null);
  const onLongPressRef = useRef(onLongPress);
  const onClickRef = useRef(onClick);
  onLongPressRef.current = onLongPress;
  onClickRef.current = onClick;

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const unblockClicks = useCallback(() => {
    blockCleanupRef.current?.();
    blockCleanupRef.current = null;
  }, []);

  const blockNextClick = useCallback(() => {
    const cleanup = () => {
      window.removeEventListener('click', blocker, true);
      if (blockCleanupRef.current === cleanup) blockCleanupRef.current = null;
    };
    const blocker = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      cleanup();
    };
    unblockClicks();
    blockCleanupRef.current = cleanup;
    window.addEventListener('click', blocker, true);
    window.setTimeout(cleanup, 900);
  }, [unblockClicks]);

  const cancel = useCallback(() => {
    stopTimer();
    startRef.current = null;
    setPressing(false);
  }, [stopTimer]);

  useEffect(() => {
    return () => {
      stopTimer();
      unblockClicks();
      if (resetFiredTimerRef.current !== null) window.clearTimeout(resetFiredTimerRef.current);
    };
  }, [stopTimer, unblockClicks]);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (disabled || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stopTimer();
    firedRef.current = false;
    if (resetFiredTimerRef.current !== null) {
      window.clearTimeout(resetFiredTimerRef.current);
      resetFiredTimerRef.current = null;
    }
    startRef.current = { x: event.clientX, y: event.clientY };
    setPressing(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      startRef.current = null;
      firedRef.current = true;
      setPressing(false);
      blockNextClick();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(12);
        } catch {
          /* vibration is best-effort */
        }
      }
      resetFiredTimerRef.current = window.setTimeout(() => {
        firedRef.current = false;
        resetFiredTimerRef.current = null;
      }, 1000);
      onLongPressRef.current();
    }, delay);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const start = startRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > tolerance) cancel();
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancel();
  };

  const onPointerCancel = () => cancel();

  const onPointerLeave = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse') cancel();
  };

  const handleClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (firedRef.current) {
      event.preventDefault();
      event.stopPropagation();
      firedRef.current = false;
      return;
    }
    onClickRef.current?.(event);
  };

  const handleContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    // Long holds on mobile raise a native callout / context menu; block it on long-press targets.
    event.preventDefault();
  };

  return {
    pressing,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onClick: handleClick,
      onContextMenu: handleContextMenu
    }
  };
}

interface LongPressButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onPress?: () => void;
  onLongPress: () => void;
  /** Small floating label shown while the user holds the button. */
  pressingTip?: ReactNode;
  delay?: number;
}

/** A regular button that also fires `onLongPress` after a steady hold. */
export const LongPressButton = forwardRef<HTMLButtonElement, LongPressButtonProps>(function LongPressButton(
  { onPress, onLongPress, pressingTip, delay = 560, className, children, disabled, ...rest },
  ref
) {
  const { pressing, handlers } = useLongPress({
    onLongPress,
    onClick: onPress ? () => onPress() : undefined,
    delay,
    disabled: Boolean(disabled)
  });

  return (
    <button
      {...rest}
      ref={ref}
      type={rest.type ?? 'button'}
      disabled={disabled}
      className={cn('longpressable', className, pressing && 'is-pressing')}
      {...handlers}
    >
      {children}
      {pressing && pressingTip ? (
        <span className="longpress-tip" aria-hidden="true">
          {pressingTip}
        </span>
      ) : null}
    </button>
  );
});
