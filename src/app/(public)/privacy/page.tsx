import type { Metadata } from "next";
import { LEGAL_UPDATED, SUPPORT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy policy · Brix4" };

const sections: { id?: string; title: string; body: React.ReactNode }[] = [
  {
    title: "Who we are",
    body: (
      <p>
        Brix4 is a CRM for property brokers in India, at brix4.com, on agent sites at <em>name</em>.brix4.com, and in the Brix4
        Android app. This policy explains what we collect, why, and the choices you have. It follows India&apos;s Digital Personal
        Data Protection Act, 2023.
      </p>
    )
  },
  {
    title: "What brokers put into Brix4",
    body: (
      <>
        <p>
          Brokers add leads (names, phone numbers, emails, what they are looking for), listings, owner details, call notes and
          follow-up dates. That data belongs to the broker&apos;s agency. We store it to run the service and do not sell it, share
          it with other agencies, or use it to contact those people ourselves.
        </p>
        <p>Only members of the agency can see it. Owner contact details and commission are visible to the agency&apos;s team only.</p>
      </>
    )
  },
  {
    title: "Your account",
    body: (
      <p>
        Your name, email, agency name and password (stored hashed by our database provider), or your Google account name and
        email if you sign in with Google.
      </p>
    )
  },
  {
    id: "home-seekers",
    title: "When you look for a home on Brix4",
    body: (
      <>
        <p>
          You can search without an account. To open a property, on brix4.com or in the app, you sign in. We then save, in your
          account:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>your email, name and mobile number. We do not check the number with a code;</li>
          <li>the properties and projects you open, and when. Owners and agents cannot see what you viewed;</li>
          <li>the homes and searches you save, your enquiries, visits and messages.</li>
        </ul>
        <p>
          <strong>When you contact an owner or agent</strong>, by tapping Call or WhatsApp, sending an enquiry, booking a visit or
          starting a chat, they get your name, your mobile number and which property you asked about. They may call or WhatsApp
          you about it. Viewing a property alone sends them nothing.
        </p>
        <p>
          <strong>Ads</strong> marked Sponsored are from agents and builders on Brix4. We pick them only by the city and filters you
          search with, never by who you are. We count views and taps; if you tap one and later contact that business, it sees that you
          came from its ad. It never sees who only looked.
        </p>
      </>
    )
  },
  {
    title: "Phone app permissions",
    body: (
      <>
        <p>The Android app asks for each permission only when you use the feature that needs it, and works without them:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Contacts</strong>: when you tap &quot;Pick from contacts&quot; while adding a lead, to fill in the name and
            number of the one contact you choose. We never upload your address book.
          </li>
          <li>
            <strong>Location</strong>: when you tap &quot;Save location&quot; on a listing, to store where the property is, or
            &quot;Near me&quot; in the home search, to show homes in your city. Only while the app is open, never in the
            background, never stored for Near me, and never to track you.
          </li>
          <li>
            <strong>Camera and photos</strong>: when you add photos to a listing or set your profile photo. Only the photos
            you pick are uploaded.
          </li>
          <li>
            <strong>Microphone</strong>: only while you hold or tap the mic button to speak a search or a note. The words are
            turned into text by your phone&apos;s speech service (on the website, your browser&apos;s) and typed into the box;
            Brix4 does not keep the recording. The mic is never on in the background, and what you say is never used for
            ads or profiling.
          </li>
          <li>
            <strong>Phone</strong>: the Call button opens your phone&apos;s dialer. Brix4 does not read your call log or SMS.
          </li>
        </ul>
      </>
    )
  },
  {
    title: "Property location and maps",
    body: (
      <p>
        When you tap &quot;Use my current location&quot; while adding a property, we store that point as the property&apos;s place on
        the map. To fill in the address and to show what is nearby (metro, schools, hospitals), our server sends the point, or the
        area&apos;s name, to map services that use OpenStreetMap data (Nominatim and Photon), without your name or account. Signed-in
        visitors can see the property&apos;s place on the map.
      </p>
    )
  },
  {
    title: "Usage and approximate location",
    body: (
      <p>
        When you use Brix4 we record when you were last active, which app you used (web or Android) and the approximate city of
        the network you connected from (from your IP address, not GPS). This helps us support agencies and spot misuse.
      </p>
    )
  },
  {
    title: "Cookies and analytics",
    body: (
      <p>
        Sign-in uses necessary cookies. On our public pages (home page and agent sites) we use Google Analytics and Microsoft
        Clarity to understand which pages help visitors, only if you click &quot;Accept&quot;. Clarity records how pages are used
        with form fields masked. You can change your choice any time with &quot;Cookie choices&quot; in the footer. We never use
        analytics inside the broker dashboard.
      </p>
    )
  },
  {
    title: "Enquiries on agent sites",
    body: (
      <p>
        If you send an enquiry on a broker&apos;s site, your name, phone and message go to that broker as a lead. The broker may
        call or WhatsApp you about properties. Ask the broker, or us, to delete it.
      </p>
    )
  },
  {
    title: "Who processes data for us",
    body: (
      <p>
        Supabase (database, sign-in and file storage), Vercel (hosting), Google (sign-in with Google, and Analytics if you
        accept, and Firebase, which delivers phone notifications if you turn them on in the Android app) and Microsoft
        (Clarity, if you accept). They process data only to provide their service to us.
      </p>
    )
  },
  {
    title: "How long we keep it",
    body: (
      <p>
        Home seekers&apos; accounts and activity: until you ask us to delete the account. Agency data: as long as the
        agency&apos;s account is open. When an agency asks us to close its account we delete its data within 30
        days, except what the law requires us to keep.
      </p>
    )
  },
  {
    title: "Your rights",
    body: (
      <p>
        You can ask to see, correct or delete your personal data, or withdraw consent, by writing to{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[color:var(--brand)]">
          {SUPPORT_EMAIL}
        </a>
        . We reply within 30 days. If you are not satisfied you may complain to the Data Protection Board of India.
      </p>
    )
  },
  {
    id: "delete-account",
    title: "Deleting your account",
    body: (
      <>
        <p>
          To delete your Brix4 account, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20Brix4%20account`} className="text-[color:var(--brand)]">
            {SUPPORT_EMAIL}
          </a>{" "}
          from the email address you sign in with, with the subject &quot;Delete my Brix4 account&quot;. You can also do this from
          the Brix4 Android app: Account → Delete my account.
        </p>
        <p>
          We delete your login, profile, saved homes, enquiries and messages within 30 days. If you own an agency, its leads,
          listings and team data are deleted too, unless another owner keeps the agency open. Records the law requires us to keep
          (such as payment invoices) are kept for as long as the law says, then deleted.
        </p>
      </>
    )
  },
  {
    title: "Grievance officer",
    body: (
      <p>
        Questions or complaints about this policy:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[color:var(--brand)]">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    )
  }
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">Last updated {LEGAL_UPDATED}</p>
      <div className="mt-8 space-y-7">
        {sections.map((s) => (
          <section key={s.title} id={s.id} className="scroll-mt-20 space-y-2 text-sm leading-relaxed">
            <h2 className="font-heading text-lg font-semibold">{s.title}</h2>
            {s.body}
          </section>
        ))}
      </div>
    </main>
  );
}
