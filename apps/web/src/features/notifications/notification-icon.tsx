import type { LucideIcon } from "lucide-react";
import {
  CircleCheck,
  CircleX,
  Clock,
  FileCheck,
  LogIn,
  LogOut,
  MapPin,
  MapPinOff,
  MapPinX,
  MessageCircleQuestion,
  MessageSquare,
  Navigation,
  PackageCheck,
  PhoneCall,
  Route,
  TimerOff,
  Truck,
  Undo2,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { notificationTone } from "./notification-kinds";
import type { NotificationTone } from "./notification-kinds";
import type { Notification } from "./notifications.types";

const KIND_ICONS: Record<Notification["kind"], LucideIcon> = {
  request_accepted: CircleCheck,
  request_declined: CircleX,
  request_expired: TimerOff,
  stop_arrived: MapPin,
  delivery_completed: PackageCheck,
  running_late: Clock,
  location_lost: MapPinOff,
  proof_uploaded: FileCheck,
  approaching_stop: Navigation,
  arrival_far_from_stop: MapPinX,
  zone_entered: LogIn,
  zone_exited: LogOut,
  check_in_answered: MessageCircleQuestion,
  check_in_unanswered: PhoneCall,
  driver_request_received: Truck,
  driver_request_withdrawn: Undo2,
  driver_stops_changed: Route,
  driver_message_received: MessageSquare,
  driver_check_in_requested: MessageCircleQuestion,
};

const toneClasses: Record<NotificationTone, string> = {
  action: "bg-warning-soft text-warning-text",
  good: "bg-success-soft text-success-text",
  neutral: "bg-muted text-muted-foreground",
};

type NotificationIconProps = {
  kind: Notification["kind"];
  /** Read already: the colour steps back with the words. */
  quiet?: boolean;
};

/** What happened, as a picture in the colour of how much it matters. */
export function NotificationIcon({
  kind,
  quiet = false,
}: NotificationIconProps) {
  const Icon = KIND_ICONS[kind];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid size-8 shrink-0 place-items-center rounded-full",
        toneClasses[quiet ? "neutral" : notificationTone(kind)]
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}
