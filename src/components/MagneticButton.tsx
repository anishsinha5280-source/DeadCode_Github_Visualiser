import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

interface MagneticButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'default' | 'primary' | 'amber';
  strength?: number;
  reducedMotion?: boolean;
}

export function MagneticButton({
  children,
  variant = 'default',
  strength = 0.22,
  reducedMotion = false,
  className = '',
  style,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!reducedMotion && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
      ref.current.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (ref.current) {
      ref.current.style.transform = 'translate3d(0, 0, 0)';
    }
    onMouseLeave?.(e);
  };

  const variantClass =
    variant === 'primary'
      ? 'arch-btn--primary'
      : variant === 'amber'
        ? 'arch-btn--amber'
        : '';

  return (
    <button
      ref={ref}
      type="button"
      className={`arch-btn ${variantClass} ${className}`.trim()}
      style={style}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      {...rest}
    >
      {children}
    </button>
  );
}
