import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        'flex h-9 w-full rounded-lg border border-[#26323F] bg-[#101820] px-3 py-1.5 text-sm text-[#F5F7FA] placeholder:text-[#9AA7B2]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BABC4]/50 focus-visible:border-[#2BABC4] disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = 'Input';
