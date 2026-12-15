import type { DriverRequestListResponseDtoOutput } from "@roadvant/api-client";
import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { driverKeys } from "@/features/driver/driver.keys";
import type { authClient } from "@/lib/auth-client";
import { SessionQueryProvider } from "@/lib/tanstack-query/session-query-provider";

import {
  useSendVerificationCode,
  useVerifyEmail,
} from "./verify-email.mutation";

type AuthClient = typeof authClient;

const auth = vi.hoisted(() => ({
  send: vi.fn<AuthClient["emailOtp"]["sendVerificationOtp"]>(),
  verify: vi.fn<AuthClient["emailOtp"]["verifyEmail"]>(),
  refetch: vi.fn<() => Promise<void>>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Mock only the external auth operations this test exercises.
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: auth.send, verifyEmail: auth.verify },
    $store: { atoms: { session: { get: () => ({ refetch: auth.refetch }) } } },
  },
}));

function Wrapper({ children }: PropsWithChildren) {
  return (
    <SessionQueryProvider sessionId="first">{children}</SessionQueryProvider>
  );
}

describe("email verification", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.refetch.mockResolvedValue();
    onlineManager.setOnline(true);
    auth.send.mockResolvedValue({ data: { success: true }, error: null });
    auth.verify.mockResolvedValue({ data: { status: true }, error: null });
  });

  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.useRealTimers();
  });

  it("sends a verification code to the supplied account email", async () => {
    const { result } = renderHook(
      () => useSendVerificationCode("driver@test.com"),
      { wrapper: Wrapper }
    );

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(auth.send).toHaveBeenCalledExactlyOnceWith({
      email: "driver@test.com",
      type: "email-verification",
    });
  });

  it("refreshes the session and invalidates this driver's lists after verification", async () => {
    const { result } = renderHook(
      () => ({
        mutation: useVerifyEmail("driver-id", "driver@test.com"),
        client: useQueryClient(),
      }),
      { wrapper: Wrapper }
    );

    const cachedList: DriverRequestListResponseDtoOutput = {
      data: [],
      meta: { page: 1, pageCount: 0, pageSize: 20, total: 0 },
    };

    const requestsKey = driverKeys.infiniteList("driver-id", "requests", 20);
    const activeKey = driverKeys.infiniteList("driver-id", "active", 20);

    const otherDriverKey = driverKeys.infiniteList(
      "other-driver",
      "requests",
      20
    );

    for (const key of [requestsKey, activeKey, otherDriverKey]) {
      result.current.client.setQueryData(key, {
        pages: [cachedList],
        pageParams: [1],
      });
    }

    await act(async () => {
      await result.current.mutation.mutateAsync("123456");
    });

    expect(auth.verify).toHaveBeenCalledWith({
      email: "driver@test.com",
      otp: "123456",
    });

    expect(auth.refetch).toHaveBeenCalledWith({
      query: { disableCookieCache: true },
    });

    expect(
      result.current.client.getQueryState(requestsKey)?.isInvalidated
    ).toBeTruthy();

    expect(
      result.current.client.getQueryState(activeKey)?.isInvalidated
    ).toBeTruthy();

    expect(result.current.client.getQueryState(otherDriverKey)).toMatchObject({
      isInvalidated: false,
      data: { pages: [cachedList], pageParams: [1] },
    });
  });

  it.each(["Invalid OTP", "OTP has expired"])(
    "keeps failed verification retryable: %s",
    async (message) => {
      auth.verify.mockResolvedValueOnce({
        data: null,
        error: { message, status: 400, statusText: "Bad Request" },
      });

      const { result } = renderHook(
        () => useVerifyEmail("driver-id", "driver@test.com"),
        { wrapper: Wrapper }
      );

      await act(async () => {
        await expect(result.current.mutateAsync("123456")).rejects.toThrow(
          message
        );
      });

      expect(auth.refetch).not.toHaveBeenCalled();
      expect(auth.verify).toHaveBeenCalledOnce();

      await act(async () => {
        await result.current.mutateAsync("654321");
      });

      expect(auth.verify).toHaveBeenCalledTimes(2);

      expect(auth.verify).toHaveBeenLastCalledWith({
        email: "driver@test.com",
        otp: "654321",
      });

      expect(auth.refetch).toHaveBeenCalledExactlyOnceWith({
        query: { disableCookieCache: true },
      });
    }
  );

  it("reports rate limiting without retrying the request", async () => {
    auth.send.mockResolvedValueOnce({
      data: null,
      error: { status: 429, statusText: "Too Many Requests" },
    });

    const { result } = renderHook(
      () => useSendVerificationCode("driver@test.com"),
      { wrapper: Wrapper }
    );

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow(
        "Too many attempts"
      );
    });

    expect(auth.send).toHaveBeenCalledOnce();
  });

  it("refuses offline submissions and does not replay them after reconnecting", async () => {
    vi.useFakeTimers();
    onlineManager.setOnline(false);

    const { result } = renderHook(
      () => useSendVerificationCode("driver@test.com"),
      { wrapper: Wrapper }
    );

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow("offline");
    });

    await act(async () => {
      onlineManager.setOnline(true);
      await vi.runAllTimersAsync();
    });

    expect(auth.send).not.toHaveBeenCalled();
  });
});
