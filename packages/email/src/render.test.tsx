import { describe, expect, it } from "vitest";

import {
  renderDeliveryNotificationEmail,
  renderDriverCancellationEmail,
  renderDriverRequestEmail,
  renderOrganizationInvitationEmail,
  renderApproachingStopEmail,
  renderCustomerDelayEmail,
  renderTrackingLinkEmail,
} from "./render";

const LOGO_URL = "https://app.example.test/roadvant-lockup-email@2x.png";

describe(renderDriverRequestEmail, () => {
  it("renders the broker, load number, and request URL", async () => {
    const html = await renderDriverRequestEmail(
      {
        organizationName: "Northstar Logistics",
        loadNumber: "LOAD-42",
        requestUrl: "https://app.roadvant.test/driver/requests/request-42",
      },
      LOGO_URL
    );

    expect(html).toContain("Northstar Logistics");
    expect(html).toContain("LOAD-42");

    expect(html).toContain(
      "https://app.roadvant.test/driver/requests/request-42"
    );
  });
});

describe(renderOrganizationInvitationEmail, () => {
  it("renders the inviter, organization, and exact acceptance URL", async () => {
    const html = await renderOrganizationInvitationEmail(
      {
        invitationUrl:
          "https://app.roadvant.test/accept-invitation?invitationId=invite-123",
        inviterName: "Olivia Bennett",
        organizationName: "Northstar Logistics",
      },
      LOGO_URL
    );

    expect(html).toContain("Olivia Bennett");
    expect(html).toContain("Northstar Logistics");

    expect(html).toContain(
      "https://app.roadvant.test/accept-invitation?invitationId=invite-123"
    );
  });
});

describe(renderDriverCancellationEmail, () => {
  it("renders cancellation details with escaped identity and the authenticated delivery URL", async () => {
    const html = await renderDriverCancellationEmail(
      {
        loadNumber: "LOAD-42",
        driverName: "<script>alert(1)</script>",
        driverEmail: "driver@example.test",
        cancelledAt: "2026-10-30T12:00:00.000Z",
        deliveryUrl: "https://app.example.test/deliveries/42",
      },
      LOGO_URL
    );

    expect(html).toContain("LOAD-42");

    expect(html).toStrictEqual(
      expect.stringMatching(
        /driver@example.test[\s\S]*2026-10-30T12:00:00.000Z/u
      )
    );

    expect(html).toContain("https://app.example.test/deliveries/42");
    expect(html).toMatch(/Please assign\s+another driver/u);
    expect(html).not.toContain("<script>");
  });
});

describe(renderTrackingLinkEmail, () => {
  it("escapes the shipper reference and links to the tracking page", async () => {
    const html = await renderTrackingLinkEmail(
      {
        organizationName: "Acme Freight",
        reference: "<script>alert(1)</script>",
        trackingUrl: "https://app.example.test/t/token",
      },
      LOGO_URL
    );

    expect(html).toContain("Acme Freight");
    expect(html).toContain("https://app.example.test/t/token");
    expect(html).not.toContain("<script>");
  });
});

describe(renderDeliveryNotificationEmail, () => {
  it("renders the sentence, the delivery link and the settings link, escaping the driver's address", async () => {
    const html = await renderDeliveryNotificationEmail(
      {
        title: "Request declined",
        sentence: "<b>x</b>@example.test declined LOAD-42.",
        loadNumber: "LOAD-42",
        deliveryUrl: "https://app.example.test/deliveries/42",
        settingsUrl: "https://app.example.test/settings?section=notifications",
      },
      LOGO_URL
    );

    expect(html).toContain("Request declined");

    expect(html).toContain("https://app.example.test/deliveries/42");

    expect(html).toContain(
      "https://app.example.test/settings?section=notifications"
    );

    expect(html).not.toContain("<b>x</b>");
  });
});

describe(renderApproachingStopEmail, () => {
  it("names the stop by place and never includes a tracking link", async () => {
    const html = await renderApproachingStopEmail(
      {
        organizationName: "Cedar Ridge Freight",
        reference: "PO-1234",
        stopPlace: "Joliet, Illinois",
      },
      LOGO_URL
    );

    expect(html).toContain(
      "Shipment PO-1234 is about 30 minutes from Joliet, Illinois"
    );

    expect(html).not.toContain("/t/");
    expect(html).not.toContain("href=");
  });
});

describe(renderCustomerDelayEmail, () => {
  const props = {
    organizationName: "Cedar Ridge Freight",
    reference: "PO-1234",
    stopPlace: "Aurora, Colorado",
    stopKind: "Drop-off",
    etaText: "9:20 AM MST, Wed, Nov 25",
    windowText: "6:00–8:00 AM MST",
    message: "Traffic on <b>I-25</b>; we will update you.",
    trackingUrl: "https://app.example.test/t/token",
  };

  it("states the new estimate and escapes the dispatcher's note", async () => {
    const html = await renderCustomerDelayEmail(props, LOGO_URL);

    expect(html).toContain("9:20 AM MST, Wed, Nov 25");
    expect(html).toContain("after the planned window of 6:00–8:00 AM MST");
    expect(html).toContain("https://app.example.test/t/token");
    expect(html).not.toContain("<b>I-25</b>");
  });

  it("leaves the tracking button out when no link was made", async () => {
    const html = await renderCustomerDelayEmail(
      {
        ...props,
        message: null,
        trackingUrl: null,
      },
      LOGO_URL
    );

    expect(html).not.toContain("/t/");
    expect(html).not.toContain("Track shipment");
  });
});
