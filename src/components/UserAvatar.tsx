import { getInitials } from '../data/accountStore';

interface UserAvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-label-sm',
  md: 'w-11 h-11 text-label-lg',
  lg: 'w-16 h-16 text-headline-sm',
  xl: 'w-24 h-24 md:w-28 md:h-28 text-headline-md',
};

export function UserAvatar({ src, name, size = 'sm', className = '' }: UserAvatarProps) {
  const base = SIZE_CLASSES[size];

  if (src) {
    return (
      <img
        src={src}
        alt={`${name} profile photo`}
        className={`${base} rounded-full object-cover border border-outline-variant shrink-0 bg-surface-container ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${base} rounded-full bg-primary text-on-primary font-headline font-semibold inline-flex items-center justify-center border border-outline-variant/40 shrink-0 select-none ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
