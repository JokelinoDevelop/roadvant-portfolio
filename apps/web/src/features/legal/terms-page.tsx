// Draft, pending legal review. Bracketed placeholders are facts the project
// owner must supply before launch.
import { LEGAL_DOCUMENT_VERSIONS } from "@roadvant/shared/legal-documents";
import { Link } from "@tanstack/react-router";

import { LegalLayout } from "./legal-layout";
import type { LegalSection } from "./legal-layout";

const sections: LegalSection[] = [
  {
    id: "service",
    title: "The service",
    content: (
      <>
        <p>
          Roadvant is software for freight brokers and carriers to plan
          deliveries, send them to drivers, follow them on a map while they are
          under way, collect proof of delivery and paperwork, and talk to the
          driver about each delivery. It consists of a web application for
          office staff and a mobile application for drivers.
        </p>
        <p>
          The service is provided by [Company legal name], [Address] (“we”,
          “us”). These terms are an agreement between us and you, the person
          using the service, and, where you use it for an organization, that
          organization.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and organizations",
    content: (
      <>
        <p>
          You need an account to use Roadvant. Give accurate information, keep
          your password and sign-in method secure, and tell us at [Contact
          email] if you believe someone else has used your account. You are
          responsible for what happens under your account.
        </p>
        <p>
          Office staff work inside an <strong>organization</strong>. The person
          who opens an organization becomes its owner and may invite others and
          give them roles. The organization is responsible for who it invites,
          the permissions it grants, and for having the authority to accept
          these terms on its own behalf.
        </p>
        <p>
          Drivers use their own account to receive delivery requests from one or
          more organizations. Accepting a request shares the information
          described in our <Link to="/legal/privacy">Privacy Policy</Link> with
          the organization that sent it while the delivery is open.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    content: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>
            track a person who has not agreed to it, or use the service to
            follow anyone outside a delivery they accepted;
          </li>
          <li>
            upload content you have no right to share, or that is unlawful,
            deceptive or harmful;
          </li>
          <li>
            try to reach another organization’s data, test or bypass our
            security, or disrupt the service;
          </li>
          <li>
            copy, resell or build a competing product from the service, or
            access it by automated means other than the interfaces we provide;
          </li>
          <li>use the service in breach of applicable law.</li>
        </ul>
        <p>
          We may suspend access that puts the service, other customers or other
          people at risk, and will tell you why where we lawfully can.
        </p>
      </>
    ),
  },
  {
    id: "customer-data",
    title: "Your data",
    content: (
      <>
        <p>
          Your organization owns the business records it puts into Roadvant:
          deliveries, stops, customers, carriers, tracking history, proof of
          delivery, documents and messages (“customer data”). You give us
          permission to store and process customer data only to provide, secure
          and support the service for you, as set out in our{" "}
          <Link to="/legal/dpa">Data Processing Agreement</Link>.
        </p>
        <p>
          You are responsible for the lawfulness of customer data, including
          telling your drivers and customers how their information is used and
          having a lawful basis to share it with us.
        </p>
        <p>
          How we handle personal information, including drivers’ location, is
          described in our <Link to="/legal/privacy">Privacy Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: "availability",
    title: "Availability and changes",
    content: (
      <>
        <p>
          We work to keep Roadvant available and secure but do not promise
          uninterrupted or error-free operation. Location updates depend on the
          driver’s phone, its settings and its network, so a map position can be
          late or missing.
        </p>
        <p>
          We may change the service. If we change these terms in a way that
          matters, we will publish the new version with a new effective date and
          ask you to accept it the next time you sign in. Continuing to use the
          service requires accepting the current terms.
        </p>
      </>
    ),
  },
  {
    id: "termination",
    title: "Termination and deletion",
    content: (
      <>
        <p>
          You may stop using Roadvant at any time and{" "}
          <Link to="/legal/delete-account">delete your account</Link> in the
          app. Organizations keep their records of deliveries you took part in.
          An organization’s owner can export its records and schedule it for
          deletion in settings; it is erased 30 days later unless an owner
          cancels.
        </p>
        <p>
          We may end or suspend your access if you materially breach these
          terms, if we are required to by law, or if we discontinue the service
          with reasonable notice. When the service ends for an organization we
          delete its customer data as described in the{" "}
          <Link to="/legal/dpa">Data Processing Agreement</Link>.
        </p>
      </>
    ),
  },
  {
    id: "liability",
    title: "Disclaimers and limits of liability",
    content: (
      <>
        <p>
          The service is provided “as is”. To the extent the law allows, we
          disclaim implied warranties of merchantability, fitness for a
          particular purpose and non-infringement.
        </p>
        <p>
          To the extent the law allows, neither party is liable for indirect,
          incidental, special or consequential damages, or for lost profits or
          revenue, and our total liability under these terms is limited to the
          amounts you paid us for the service in the twelve months before the
          claim. Nothing in these terms limits liability that cannot be limited
          by law.
        </p>
        <p>
          Roadvant does not dispatch, carry or insure freight. Decisions about
          loads, routes, drivers and payments remain yours.
        </p>
      </>
    ),
  },
  {
    id: "law",
    title: "Governing law",
    content: (
      <p>
        These terms are governed by the laws of [Governing law jurisdiction],
        and disputes are subject to the courts of [Venue], except where the law
        of your place of residence gives you the right to bring claims
        elsewhere.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <p>
        Questions about these terms: [Company legal name], [Address], [Contact
        email].
      </p>
    ),
  },
];

export function TermsPage() {
  return (
    <LegalLayout
      intro={
        <p>
          These terms govern your use of Roadvant. By creating an account or
          using the service you agree to them.
        </p>
      }
      sections={sections}
      title="Terms of Service"
      version={LEGAL_DOCUMENT_VERSIONS.terms}
    />
  );
}
