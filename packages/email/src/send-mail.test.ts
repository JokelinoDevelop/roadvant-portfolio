import type { SendMailOptions } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CancellationMailNotAcceptedError } from "./email.exceptions";
import { getMailTransporter } from "./nodemailer";
import {
  sendDriverCancellationMail,
  sendDriverRequestMail,
  sendOrganizationInvitationMail,
} from "./send-mail";

// Exercise the Promise overload used by the sender.
function spyOnSendMail() {
  const transport: {
    sendMail: (
      message: SendMailOptions
    ) => Promise<Partial<SMTPTransport.SentMessageInfo>>;
  } = getMailTransporter();

  return vi.spyOn(transport, "sendMail");
}

describe(sendOrganizationInvitationMail, () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("propagates an SMTP delivery failure", async () => {
    spyOnSendMail().mockRejectedValue(new Error("SMTP unavailable"));

    await expect(
      sendOrganizationInvitationMail("alex@northstar.dev", {
        invitationUrl:
          "https://app.roadvant.test/accept-invitation?invitationId=invite-123",
        inviterName: "Olivia Bennett",
        organizationName: "Northstar Logistics",
      })
    ).rejects.toThrow("SMTP unavailable");
  });
});

describe(sendDriverRequestMail, () => {
  it("propagates SMTP failure for a driver request", async () => {
    spyOnSendMail().mockRejectedValue(new Error("SMTP unavailable"));

    await expect(
      sendDriverRequestMail("driver@example.com", {
        organizationName: "Northstar Logistics",
        loadNumber: "LOAD-42",
        requestUrl: "https://app.roadvant.test/driver/requests/request-42",
      })
    ).rejects.toThrow("SMTP unavailable");
  });

  it("heads the email with the lockup served from the web app", async () => {
    const sendMailSpy = spyOnSendMail().mockResolvedValue({
      accepted: ["driver@example.com"],
    });

    await sendDriverRequestMail("driver@example.com", {
      organizationName: "Northstar Logistics",
      loadNumber: "LOAD-42",
      requestUrl: "https://app.roadvant.test/driver/requests/request-42",
    });

    const [{ html }] = sendMailSpy.mock.lastCall ?? [{}];

    expect(html).toMatch(
      /<img[^>]*alt="Roadvant"[^>]*src="https:\/\/app\.example\.test\/roadvant-lockup-email@2x\.png"/u
    );
  });
});

describe(sendDriverCancellationMail, () => {
  const to = "broker@example.test";

  const props = {
    driverName: "Driver",
    driverEmail: "driver@example.test",
    cancelledAt: "2026-10-30T12:00:00.000Z",
    loadNumber: "LOAD-1",
    deliveryUrl: "https://app.example.test/deliveries/42",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("propagates SMTP failure", async () => {
    spyOnSendMail().mockRejectedValue(new Error("SMTP unavailable"));

    await expect(sendDriverCancellationMail(to, props)).rejects.toThrow(
      "SMTP unavailable"
    );
  });

  it("rejects unsuccessful SMTP acceptance", async () => {
    spyOnSendMail().mockResolvedValue({
      accepted: [],
      rejected: [to],
      pending: [],
      response: "550 Rejected",
      messageId: "test",
      envelope: { from: "test@example.test", to: [to] },
    });

    await expect(sendDriverCancellationMail(to, props)).rejects.toThrow(
      CancellationMailNotAcceptedError
    );
  });

  it("returns successful SMTP acceptance", async () => {
    spyOnSendMail().mockResolvedValue({
      accepted: [to],
      rejected: [],
      pending: [],
      response: "250 OK",
      messageId: "test",
      envelope: { from: "test@example.test", to: [to] },
    });

    await expect(sendDriverCancellationMail(to, props)).resolves.toMatchObject({
      accepted: [to],
    });
  });
});
