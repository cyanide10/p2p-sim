import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Push buttons on a control desk: a 1.5px rim, a keycap shadow along the
 * bottom edge that flattens when pressed, and the amber lamp as focus ring.
 * On a board (.board) the tokens switch to the board's steps by themselves.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border-[1.5px] border-transparent font-bold leading-tight whitespace-nowrap no-underline transition-[background-color,color,border-color,box-shadow,transform] duration-100 outline-none select-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:not-disabled:not-aria-[haspopup]:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_-3px_0_rgb(0_0_0/0.4),0_1px_2px_rgb(22_32_42/0.25)] hover:not-disabled:bg-primary/88 active:not-disabled:shadow-[inset_0_-1px_0_rgb(0_0_0/0.4)]",
        signal:
          "border-lamp bg-lamp text-board shadow-[inset_0_-3px_0_rgb(0_0_0/0.25),0_0_0_0_var(--lamp-caution)] hover:not-disabled:shadow-[inset_0_-3px_0_rgb(0_0_0/0.25),0_0_18px_-2px_var(--lamp-caution)] hover:not-disabled:brightness-110 active:not-disabled:shadow-[inset_0_-1px_0_rgb(0_0_0/0.25)]",
        outline:
          "border-input bg-card text-foreground shadow-[inset_0_-2px_0_var(--muted),0_1px_1px_rgb(22_32_42/0.08)] active:not-disabled:shadow-[inset_0_-1px_0_var(--muted)] hover:not-disabled:border-foreground aria-expanded:border-foreground dark:bg-transparent dark:shadow-none",
        secondary:
          "border-foreground bg-transparent text-foreground hover:not-disabled:bg-muted",
        ghost:
          "text-muted-foreground hover:not-disabled:bg-muted hover:not-disabled:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "border-foreground bg-transparent text-danger hover:not-disabled:border-danger",
        stop:
          "border-danger bg-danger text-danger-foreground shadow-[inset_0_-3px_0_rgb(0_0_0/0.3)] hover:not-disabled:brightness-110 active:not-disabled:shadow-[inset_0_-1px_0_rgb(0_0_0/0.3)]",
        link: "h-auto! border-0 p-0! font-semibold text-muted-foreground underline underline-offset-3 hover:text-foreground",
      },
      size: {
        default:
          "min-h-[38px] px-4 pt-[7px] pb-[6px] text-sm has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "min-h-6 gap-1 rounded-sm px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-[30px] gap-1.5 px-2.5 pt-1 pb-[3px] text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-[46px] px-[22px] pt-2.5 pb-[9px] text-base has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-[34px] border-input bg-card text-muted-foreground shadow-none hover:not-disabled:border-foreground hover:not-disabled:text-foreground",
        "icon-xs": "size-6 rounded-sm [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-[30px] [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-[42px]",
      },
      block: { true: "w-full" },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  block,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, block, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
