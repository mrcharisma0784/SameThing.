import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:!rounded-3xl group-[.toaster]:!py-3 group-[.toaster]:!pl-4 group-[.toaster]:!pr-3 group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "!h-9 !shrink-0 !rounded-full !border-0 !bg-accent !px-4 !text-[13px] !font-semibold !text-accent-foreground !shadow-sm transition-transform active:scale-95 focus-visible:!ring-2 focus-visible:!ring-accent/50",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
