// Draft, pending legal review. Written from what the code collects; see
// privacy-data-inventory.tsx for the sources. Bracketed placeholders are facts
// the project owner must supply before launch.
import {
  LEGAL_DOCUMENT_VERSIONS,
  TRACKING_RETENTION_YEARS,
} from "@roadvant/shared/legal-documents";
import { Link } from "@tanstack/react-router";

import { LegalLayout } from "./legal-layout";
import type { LegalSection } from "./legal-layout";
import {
  PrivacyDataInventory,
  PrivacySubProcessors,
} from "./privacy-data-inventory";

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are and our role",
    content: (
      <>
        <p>
          Roadvant is provided by [Company legal name], [Address]. You can reach
          us about privacy at [Contact email].
        </p>
        <p>
          For your account (sign-in and profile) we decide how your information
          is used, so we are its <strong>controller</strong>. For delivery
          records (deliveries, stops, tracking, proof of delivery, documents,
          messages, customers and carriers) the organization using Roadvant is
          the controller and we process that information on its behalf as its{" "}
          <strong>processor</strong>, under our{" "}
          <Link to="/legal/dpa">Data Processing Agreement</Link>. Questions
          about how an organization uses delivery records are best sent to that
          organization; we will help it answer.
        </p>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect, why, and who sees it",
    content: (
      <>
        <p>
          This table lists every kind of personal information Roadvant collects.
          We collect it from you, from the organizations you work with, and from
          the driver app on your phone.
        </p>
        <PrivacyDataInventory />
      </>
    ),
  },
  {
    id: "location",
    title: "Drivers' location",
    content: (
      <>
        <p>
          The driver app collects precise location only while a delivery the
          driver started is recording. Recording begins when the driver starts
          the delivery and ends when the delivery is completed, cancelled or the
          driver stops it. While it records, the app collects location in the
          background, including when the app is closed or not in use and the
          screen is locked; the phone shows that location is in use.
        </p>
        <p>
          The only other use is the optional “Near me” view of open delivery
          requests: when the driver opens it, the app reads the phone’s position
          once, rounds it to about 1 km and sends it to find nearby pickups.
          That position is not stored with any record, though it may appear in
          server logs. Roadvant does not collect location at any other time.
        </p>
        <p>
          The position is shown to the organization that sent the delivery, and
          that organization may share a tracking link with its own customers. A
          tracking link shows an approximate (rounded) latest position and a
          line between the stops’ cities, but never the driver’s name, phone
          number or the route driven, and the organization can revoke it at any
          time.
        </p>
        <p>
          The recorded route is kept with the delivery record, which belongs to
          the organization, so that it can show where and when the load
          travelled, and is deleted {TRACKING_RETENTION_YEARS} years after the
          delivery is completed or cancelled. That period matches how long US
          freight brokers must keep their transaction records. Trip totals such
          as distance and driving time are kept with the delivery after the
          route itself is deleted.
        </p>
      </>
    ),
  },
  {
    id: "legal-bases",
    title: "Legal bases",
    content: (
      <>
        <p>Where the GDPR or similar laws apply, we rely on:</p>
        <ul>
          <li>
            <strong>Contract</strong>: to provide your account and the service
            you or your organization signed up for;
          </li>
          <li>
            <strong>Legitimate interests</strong>: to keep the service secure,
            prevent abuse and fix problems, and, for organizations, to run and
            document their deliveries;
          </li>
          <li>
            <strong>Consent</strong>: for location collection in the background
            and push notifications, which you control in your phone’s settings
            and can withdraw at any time;
          </li>
          <li>
            <strong>Legal obligation</strong>: to keep records the law requires.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Service providers",
    content: (
      <>
        <p>
          We do not sell or rent personal information and do not share it for
          advertising. We use these providers to run Roadvant, each bound to use
          the information only to provide its service to us:
        </p>
        <PrivacySubProcessors />
        <p>
          We may also disclose information when the law requires it, to protect
          people’s safety, or as part of a merger or sale of the business, with
          notice to you.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    content: (
      <p>
        Roadvant sets only the cookies needed to keep you signed in. We do not
        use advertising or analytics cookies.
      </p>
    ),
  },
  {
    id: "security",
    title: "Security",
    content: (
      <p>
        Information travels over encrypted connections. Each organization’s
        records are separated from every other organization’s, access is limited
        by role, passwords are stored only as hashes, files are kept in private
        storage and shared only through short-lived links, and tracking links
        are stored only as hashes.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your rights and choices",
    content: (
      <>
        <p>
          Depending on where you live, you may have the right to access,
          correct, delete or receive a copy of your personal information, to
          object to or restrict its use, and to withdraw consent. California
          residents have the right to know, delete and correct, and to not be
          discriminated against for using these rights; we do not sell or share
          personal information as those terms are defined there.
        </p>
        <p>
          You can change your name, picture and phone number in the app, and
          delete your account yourself in the driver app (Account) or the web
          app (Settings → Security); see{" "}
          <Link to="/legal/delete-account">how to delete your account</Link>.
          Deleting erases your sign-in and personal details within minutes;
          organizations you worked with keep your name on their records of
          deliveries you took part in. To make any other request, write to
          [Contact email]. We will verify that the request comes from you and
          answer within the time the law requires. For delivery records we will
          pass the request to the organization that controls them. You may also
          complain to your local data protection authority.
        </p>
      </>
    ),
  },
  {
    id: "transfers",
    title: "International transfers",
    content: (
      <p>
        Roadvant is operated from [Country] and our providers may process
        information in other countries. Where the law requires, we protect those
        transfers with safeguards such as the European Commission’s standard
        contractual clauses.
      </p>
    ),
  },
  {
    id: "children",
    title: "Children",
    content: (
      <p>
        Roadvant is a business tool and is not intended for anyone under 16. We
        do not knowingly collect information from children.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    content: (
      <p>
        When we change this policy we publish the new version here with a new
        effective date and ask you to review and accept it the next time you
        sign in.
      </p>
    ),
  },
];

export function PrivacyPage() {
  return (
    <LegalLayout
      intro={
        <p>
          This policy explains what personal information Roadvant collects,
          including drivers’ location, why, who can see it, how long it is kept
          and the choices you have.
        </p>
      }
      sections={sections}
      title="Privacy Policy"
      version={LEGAL_DOCUMENT_VERSIONS.privacy}
    />
  );
}
