/**
 * The "Quick links" in the footer of every page: other people's sites that students need.
 * Open each one before adding or changing it. The names are in src/i18n/en.json ("links.*").
 */
export const QUICK_LINKS = [
  {
    title: 'links.official',
    links: [
      { label: 'links.institute', href: 'https://www.iitbhu.ac.in/' },
      { label: 'links.portals', href: 'https://examination.iitbhu.ac.in/gmail_auth/' },
      { label: 'links.doaa', href: 'https://iitbhu.ac.in/dean/doaa' },
      { label: 'links.library', href: 'https://iitbhu.ac.in/cf/lib' },
      { label: 'links.antiRagging', href: 'https://www.iitbhu.ac.in/dean/dosa/antiragging' },
    ],
  },
  {
    title: 'links.clubs',
    links: [
      { label: 'links.councils', href: 'https://www.iitbhu.ac.in/dean/dosa/councils' },
      { label: 'links.studentBodies', href: 'https://www.iitbhu.ac.in/cf/sdc/student_bodies' },
      { label: 'links.sntc', href: 'https://www.sntciitbhu.co.in/' },
      { label: 'links.cops', href: 'https://www.copsiitbhu.co.in/' },
      { label: 'links.technex', href: 'https://technex.in/' },
      { label: 'links.kashiyatra', href: 'https://www.kashiyatra.org/' },
    ],
  },
  {
    title: 'links.other',
    links: [
      { label: 'links.campusloom', href: 'https://kit.campusloom.in/' },
      { label: 'links.notes', href: 'https://notes-iitbhu.vercel.app/' },
    ],
  },
] as const;
