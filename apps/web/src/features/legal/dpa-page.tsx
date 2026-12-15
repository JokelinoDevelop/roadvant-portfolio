// Draft, pending legal review. Bracketed placeholders are facts the project
// owner must supply before launch.
import { LEGAL_DOCUMENT_VERSIONS } from "@roadvant/shared/legal-documents";
import { Link } from "@tanstack/react-router";

import { LegalLayout } from "./legal-layout";
import type { LegalSection } from "./legal-layout";
import { PrivacySubProcessors } from "./privacy-data-inventory";

const sections: LegalSection[] = [
  {
    id: "roles",
    title: "Roles and scope",
    content: (
      <>
        <p>
          This agreement applies when an organization (“Customer”) uses Roadvant
          and its records contain personal information. For those records
          Customer is the controller and [Company legal name] (“Roadvant”) is
          the processor. It forms part of the{" "}
          <Link to="/legal/terms">Terms of Service</Link>; if they conflict on
          the processing of personal data, this agreement prevails.
        </p>
        <p>
          Roadvant’s own use of account information (sign-in and profile) is
          described in the <Link to="/legal/privacy">Privacy Policy</Link>, not
          here.
        </p>
      </>
    ),
  },
  {
    id: "subject-matter",
    title: "Subject matter and details of processing",
    content: (
      <ul>
        <li>
          <strong>Subject matter and purpose</strong>: hosting and operating the
          Roadvant service so Customer can plan, dispatch, track and document
          deliveries.
        </li>
        <li>
          <strong>Duration</strong>: for as long as Customer uses the service,
          then until deletion under section 8.
        </li>
        <li>
          <strong>Data subjects</strong>: Customer’s staff, drivers who accept
          Customer’s deliveries, Customer’s customers and their contacts,
          carriers and their drivers, and receivers who sign for deliveries.
        </li>
        <li>
          <strong>Categories of data</strong>: names, email addresses, phone
          numbers, addresses, drivers’ precise location during deliveries they
          started, proof-of-delivery photos and signatures, documents, and
          messages.
        </li>
        <li>
          <strong>Special categories</strong>: none are required; Customer
          should not upload them.
        </li>
      </ul>
    ),
  },
  {
    id: "instructions",
    title: "Customer's instructions",
    content: (
      <p>
        Roadvant processes Customer’s personal data only on Customer’s
        documented instructions, which are this agreement, the Terms of Service
        and Customer’s use and configuration of the service, unless the law
        requires otherwise, in which case Roadvant will tell Customer first
        where the law allows. Roadvant will tell Customer if it believes an
        instruction breaks data protection law.
      </p>
    ),
  },
  {
    id: "confidentiality",
    title: "Confidentiality",
    content: (
      <p>
        Roadvant ensures that everyone authorized to process Customer’s personal
        data is bound by confidentiality and accesses it only as needed to
        provide, secure or support the service.
      </p>
    ),
  },
  {
    id: "security",
    title: "Security measures",
    content: (
      <>
        <p>Roadvant maintains, at least, these measures:</p>
        <ul>
          <li>
            <strong>Tenant isolation</strong>: every record belongs to one
            organization and every query is limited to the signed-in user’s
            organization; another organization’s records are treated as missing.
          </li>
          <li>
            <strong>Access control</strong>: authenticated sessions, roles and
            permissions within each organization, and drivers limited to the
            deliveries sent to them.
          </li>
          <li>
            <strong>Encryption in transit</strong> for all traffic between apps,
            browsers and the service.
          </li>
          <li>
            <strong>Private file storage</strong>, reachable only through
            short-lived signed links; tracking-link and session secrets stored
            as hashes or kept server-side; passwords stored as hashes.
          </li>
          <li>
            <strong>Logging without personal data</strong>: application logs
            record identifiers, not passwords, tokens, codes or message
            contents.
          </li>
          <li>[Backups, encryption at rest and hosting certifications]</li>
        </ul>
      </>
    ),
  },
  {
    id: "sub-processors",
    title: "Sub-processors",
    content: (
      <>
        <p>
          Customer authorizes Roadvant to use the sub-processors below. Roadvant
          binds each to data protection terms no less protective than this
          agreement and remains responsible for them. Roadvant will give notice
          of a new sub-processor at least 30 days in advance by updating this
          page and emailing Customer’s owner; Customer may object on reasonable
          grounds and, if no solution is found, end the service.
        </p>
        <PrivacySubProcessors />
      </>
    ),
  },
  {
    id: "assistance",
    title: "Assistance with requests and compliance",
    content: (
      <p>
        Taking into account the nature of the processing, Roadvant helps
        Customer respond to data subjects exercising their rights, mainly
        through the service’s own tools for viewing, correcting, exporting and
        deleting records, and otherwise on request to [Contact email]. Roadvant
        forwards to Customer any request it receives about Customer’s records.
        Roadvant also provides reasonable help with data protection impact
        assessments and consultations with authorities.
      </p>
    ),
  },
  {
    id: "deletion",
    title: "Deletion at the end of the service",
    content: (
      <>
        <p>
          Customer’s owner can export Customer’s records as CSV files and
          schedule the organization for deletion in its settings. The
          organization becomes read-only at once and can be restored by an owner
          for 30 days; then Roadvant erases Customer’s personal data, stored
          files first, unless the law requires Roadvant to keep it.
        </p>
        <p>
          Documents and proof-of-delivery files are not part of the export;
          Customer may ask for them, or for deletion by Roadvant, at [Contact
          email] before the 30 days end.
        </p>
      </>
    ),
  },
  {
    id: "breach",
    title: "Personal data breaches",
    content: (
      <p>
        Roadvant notifies Customer without undue delay, and in any case within
        72 hours, after becoming aware of a personal data breach affecting
        Customer’s data, with the information Customer needs to meet its own
        obligations, and takes reasonable steps to contain and remedy it.
      </p>
    ),
  },
  {
    id: "audits",
    title: "Information and audits",
    content: (
      <p>
        Roadvant makes available the information reasonably necessary to
        demonstrate compliance with this agreement and allows audits by Customer
        or its appointed auditor, on reasonable notice, no more than once a year
        unless required by an authority or after a breach.
      </p>
    ),
  },
  {
    id: "transfers",
    title: "International transfers",
    content: (
      <p>
        Where personal data is transferred out of the European Economic Area,
        the United Kingdom or Switzerland to a country without an adequacy
        decision, the parties agree to the European Commission’s standard
        contractual clauses (module two or three, as applicable), which are
        incorporated by reference.
      </p>
    ),
  },
];

export function DpaPage() {
  return (
    <LegalLayout
      intro={
        <p>
          This Data Processing Agreement sets out how Roadvant processes
          personal data on behalf of organizations that use it.
        </p>
      }
      sections={sections}
      title="Data Processing Agreement"
      version={LEGAL_DOCUMENT_VERSIONS.dpa}
    />
  );
}
