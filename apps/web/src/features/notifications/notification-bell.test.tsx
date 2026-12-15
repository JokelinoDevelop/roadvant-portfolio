import { ApiError, Notifications } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useLocation,
  useParams,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { organizationTimeZoneClient } from "@/features/organizations/test-utils/organization-time-zone-client";

import { NotificationBell } from "./notification-bell";
import type { Notification } from "./notifications.types";

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const declined: Notification = {
  id: "notification-1",
  kind: "request_declined",
  deliveryId: "delivery-1",
  payload: { loadNumber: "LOAD-1", driverEmail: "driver@example.com" },
  createdAt: "2026-11-16T10:00:00.000Z",
  readAt: null,
};

function DeliveryRoute() {
  const { id } = useParams({ strict: false });
  const { hash } = useLocation();

  return (
    <p>
      Delivery {id} at {hash}
    </p>
  );
}

/** The bell in a top bar over a router that can open a delivery. */
function renderBell() {
  const queryClient = organizationTimeZoneClient("America/Chicago");

  const rootRoute = createRootRoute({
    component: () => (
      <>
        <NotificationBell />
        <Outlet />
      </>
    ),
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren([
      createRoute({
        component: () => <p>Home</p>,
        getParentRoute: () => rootRoute,
        path: "/",
      }),
      createRoute({
        component: DeliveryRoute,
        getParentRoute: () => rootRoute,
        path: "/deliveries/$id",
      }),
    ]),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

async function openInbox(unread: number) {
  await userEvent.click(
    await screen.findByRole("button", {
      name: `Notifications, ${unread} unread`,
    })
  );
}

describe("notification bell", () => {
  beforeEach(() => {
    vi.spyOn(Notifications, "unreadCount").mockResolvedValue(
      sdkResult({ count: 1 })
    );

    vi.spyOn(Notifications, "list").mockResolvedValue(
      sdkResult({ data: [declined], nextCursor: null })
    );

    vi.spyOn(Notifications, "unreadByDelivery").mockResolvedValue(
      sdkResult({
        data: [
          {
            count: 3,
            deliveryId: "delivery-1",
            headline: declined,
            latestAt: declined.createdAt,
          },
        ],
      })
    );

    // Opening a delivery scrolls to the top, which jsdom does not implement.
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("marks a notification read and opens its delivery at the driver section", async () => {
    const markRead = vi
      .spyOn(Notifications, "markRead")
      .mockResolvedValue(sdkResult(null));

    renderBell();
    await openInbox(1);

    await userEvent.click(
      await screen.findByRole("button", {
        name: /driver@example.com declined LOAD-1/u,
      })
    );

    expect(markRead).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: "notification-1" } })
    );

    await expect(
      screen.findByText("Delivery delivery-1 at delivery-driver-heading")
    ).resolves.toBeInTheDocument();
  });

  it("marks everything on a load read from its line, without opening it", async () => {
    const markAllRead = vi
      .spyOn(Notifications, "markAllRead")
      .mockResolvedValue({
        data: undefined,
        request: new Request("http://localhost"),
        response: new Response(null, { status: 204 }),
      });

    renderBell();
    await openInbox(1);

    // One line stands for the load's three notifications.
    await expect(
      screen.findByText("2 more on this load")
    ).resolves.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: "Mark everything on LOAD-1 as read",
      })
    );

    expect(markAllRead).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: { deliveryId: "delivery-1" } })
    );

    expect(screen.getByText("Home")).toBeInTheDocument();
  });

  it("clears the unread count when everything is marked read", async () => {
    const markAllRead = vi
      .spyOn(Notifications, "markAllRead")
      .mockResolvedValue({
        data: undefined,
        request: new Request("http://localhost"),
        response: new Response(null, { status: 204 }),
      });

    renderBell();
    await openInbox(1);

    vi.mocked(Notifications.unreadCount).mockResolvedValue(
      sdkResult({ count: 0 })
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Mark all as read" })
    );

    expect(markAllRead).toHaveBeenCalledOnce();

    await expect(
      screen.findByRole("button", { name: "Notifications" })
    ).resolves.toBeInTheDocument();
  });

  it("restores the unread state when marking read fails", async () => {
    const markRead = vi
      .spyOn(Notifications, "markRead")
      .mockRejectedValue(new ApiError("Server unavailable", 503));

    renderBell();
    await openInbox(1);
    await userEvent.click(screen.getByRole("button", { name: "All" }));

    await userEvent.click(
      await screen.findByRole("button", {
        name: /driver@example.com declined LOAD-1/u,
      })
    );

    await waitFor(() => expect(markRead).toHaveBeenCalledOnce());
    await openInbox(1);
    await userEvent.click(screen.getByRole("button", { name: "All" }));

    await expect(screen.findByText("Unread")).resolves.toBeInTheDocument();
  });
});
