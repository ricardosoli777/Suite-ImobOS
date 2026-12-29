import type { SVGProps } from "react";
import type { SuiteNavigationId } from "@/lib/module-registry";

type IconProps = SVGProps<SVGSVGElement>;

function baseProps(props: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    ...props,
  };
}

export function BrandLogoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 28 28" width={26} height={26} fill="none" aria-hidden="true" {...props}>
      <rect
        x="1.5"
        y="1.5"
        width="25"
        height="25"
        rx="7.5"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />
      <path
        d="M14 5.5L21.5 9.8V18.2L14 22.5L6.5 18.2V9.8L14 5.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M14 14L21.5 9.8M14 14L6.5 9.8M14 14V22.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.7"
      />
      <circle cx="14" cy="14" r="2.1" fill="currentColor" />
    </svg>
  );
}

export function ModuleNavIcon({ id, ...props }: { id: SuiteNavigationId } & IconProps) {
  switch (id) {
    case "overview":
      return (
        <svg {...baseProps(props)}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "studio":
      return (
        <svg {...baseProps(props)}>
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="M10 9.5L15 12L10 14.5V9.5Z" fill="currentColor" stroke="none" />
          <path d="M7 5V2.5M17 5V2.5" />
        </svg>
      );
    case "ads":
      return (
        <svg {...baseProps(props)}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.25" fill="currentColor" />
          <path d="M18.5 5.5L14.5 9.5" />
        </svg>
      );
    case "dmflow":
      return (
        <svg {...baseProps(props)}>
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <path d="M8.5 6H15.5M6 8.5V11C6 13.5 12 13 12 15.5M18 8.5V11C18 13.5 12 13 12 15.5" />
        </svg>
      );
    case "klead":
      return (
        <svg {...baseProps(props)}>
          <path d="M4 5H20L14 12.2V18.5L10 20V12.2L4 5Z" />
        </svg>
      );
    case "oferta-ativa":
      return (
        <svg {...baseProps(props)}>
          <path d="M5.5 4.5H9L10.5 9L8.2 10.6C9.4 13.1 10.9 14.6 13.4 15.8L15 13.5L19.5 15V18.5C19.5 19.6 18.6 20.5 17.5 20.5C10.3 20.1 3.9 13.7 3.5 6.5C3.5 5.4 4.4 4.5 5.5 4.5Z" />
          <path d="M14.5 5.5C16.7 5.9 18.1 7.3 18.5 9.5" />
          <path d="M14.5 9C15.5 9.3 15.7 9.5 16 10.5" />
        </svg>
      );
    case "connections":
      return (
        <svg {...baseProps(props)}>
          <path d="M10 14L14 10" />
          <path d="M7.5 11.5L5.5 13.5C3.8 15.2 3.8 17.8 5.5 19.5C7.2 21.2 9.8 21.2 11.5 19.5L13.5 17.5" />
          <path d="M16.5 12.5L18.5 10.5C20.2 8.8 20.2 6.2 18.5 4.5C16.8 2.8 14.2 2.8 12.5 4.5L10.5 6.5" />
        </svg>
      );
    case "settings":
      return (
        <svg {...baseProps(props)}>
          <path d="M4 7H10M14 7H20" />
          <circle cx="12" cy="7" r="2" />
          <path d="M4 17H14M18 17H20" />
          <circle cx="16" cy="17" r="2" />
          <path d="M4 12H6M10 12H20" />
          <circle cx="8" cy="12" r="2" />
        </svg>
      );
  }
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20L16.2 16.2" />
    </svg>
  );
}

export function ExternalArrowIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 17L17 7" />
      <path d="M9 7H17V15" />
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 12H19" />
      <path d="M13 6L19 12L13 18" />
    </svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M20 11A8 8 0 0 0 6.3 5.3L4 7.5" />
      <path d="M4 4V7.5H7.5" />
      <path d="M4 13A8 8 0 0 0 17.7 18.7L20 16.5" />
      <path d="M20 20V16.5H16.5" />
    </svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5V4.5M12 19.5V21.5M4.9 4.9L6.3 6.3M17.7 17.7L19.1 19.1M2.5 12H4.5M19.5 12H21.5M4.9 19.1L6.3 17.7M17.7 6.3L19.1 4.9" />
    </svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4A8 8 0 1 0 20 14.5Z" />
    </svg>
  );
}

export function MonitorIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20H16M12 16V20" />
    </svg>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 3L19 6V11.5C19 16.2 16 19.6 12 21C8 19.6 5 16.2 5 11.5V6L12 3Z" />
      <path d="M9.2 12.2L11.2 14.2L15 10" />
    </svg>
  );
}

export function DatabaseOffIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <ellipse cx="12" cy="5.5" rx="7" ry="2.5" />
      <path d="M5 5.5V18.5C5 19.9 8.1 21 12 21C15.9 21 19 19.9 19 18.5V5.5" />
      <path d="M5 12C5 13.4 8.1 14.5 12 14.5C15.9 14.5 19 13.4 19 12" />
    </svg>
  );
}

export function TerminalIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M7.5 9.5L10.5 12L7.5 14.5" />
      <path d="M12.5 14.5H16.5" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M6 15H5A2 2 0 0 1 3 13V5A2 2 0 0 1 5 3H13A2 2 0 0 1 15 5V6" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 12.5L9.5 17L19 7.5" />
    </svg>
  );
}

export function SidebarToggleIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4V20" />
    </svg>
  );
}

export function ActivityIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 12H7L10 5L14 19L17 12H21" />
    </svg>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12H21" />
      <path d="M12 3C14.5 5.6 15.8 8.7 15.8 12C15.8 15.3 14.5 18.4 12 21C9.5 18.4 8.2 15.3 8.2 12C8.2 8.7 9.5 5.6 12 3Z" />
    </svg>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7.5A4 4 0 0 1 16 7.5V11" />
    </svg>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 7H20" />
      <path d="M4 12H20" />
      <path d="M4 17H20" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6 6L18 18" />
      <path d="M18 6L6 18" />
    </svg>
  );
}
