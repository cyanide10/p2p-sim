import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full px-2.5 pt-2 pb-[7px] text-base file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium min-w-0 rounded-md border border-input bg-card text-foreground font-semibold tabular-nums shadow-[inset_0_1px_2px_rgb(22_32_42/0.1)] dark:shadow-[inset_0_1px_3px_rgb(0_0_0/0.4)] transition-colors outline-none placeholder:font-normal placeholder:text-muted-foreground hover:not-disabled:border-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-danger aria-invalid:bg-danger-wash",
        className
      )}
      {...props}
    />
  )
}

export { Input }
