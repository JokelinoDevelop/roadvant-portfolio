// Draft, pending legal review. Google Play links to this page as the account
// deletion address; it must stay public and work without signing in.
import { Link } from "@tanstack/react-router";

import { LegalLayout } from "./legal-layout";
import type { LegalSection } from "./legal-layout";

const sections: LegalSection[] = [
  {
    id: "in-the-app",
    title: "Delete your account in the app",
    content: (
      <>
        <h3>Driver app</h3>
        <p>
          Open <strong>Account</strong>, scroll to the bottom and tap{" "}
          <strong>Delete account</strong>. We email you a 6-digit code; enter it
          to confirm.
        </p>
        <h3>Web app</h3>
        <p>
          Sign in, open <strong>Settings → Security</strong> and choose{" "}
          <strong>Delete account</strong>, then confirm with the code we email
          you.
        </p>
        <p>
          You are signed out everywhere as soon as you confirm. Deletion can’t
          be undone; to use Roadvant again, create a new account.
        </p>
      </>
    ),
  },
  {
    id: "before-you-delete",
    title: "Before you delete",
    content: (
      <ul>
        <li>
          If you own an organization, make another member the owner or delete
          the organization first.
        </li>
        <li>
          If you are carrying a delivery you started, finish it or ask your
          broker to reassign it first.
        </li>
        <li>
          Open delivery requests you have not started are declined for you, and
          each broker is told.
        </li>
      </ul>
    ),
  },
  {
    id: "what-is-deleted",
    title: "What is deleted and what is kept",
    content: (
      <>
        <p>
          <strong>Deleted:</strong> your sign-in (email, password or Google
          link), sessions and devices, phone number, profile picture,
          notifications and preferences, memberships, and your record of
          accepting our terms. Personal data is erased within minutes of your
          confirmation.
        </p>
        <p>
          <strong>Kept:</strong> the organizations you worked with keep their
          own records of deliveries you took part in, with your name as it was
          on them: requests, activity, messages, proof of delivery and recorded
          routes. They need these records for their business and US freight
          brokers must keep them for three years. Recorded routes are deleted
          three years after the delivery closes; see our{" "}
          <Link to="/legal/privacy">Privacy Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: "cannot-sign-in",
    title: "If you can’t sign in",
    content: (
      <p>
        Email [Contact email] from the address on your account and ask us to
        delete it. We will confirm the request with you before deleting
        anything, and answer within 30 days.
      </p>
    ),
  },
];

export function DeleteAccountPage() {
  return (
    <LegalLayout
      intro={
        <p>
          How to delete your Roadvant account, and what happens to your data
          when you do.
        </p>
      }
      sections={sections}
      title="Delete your Roadvant account"
    />
  );
}
