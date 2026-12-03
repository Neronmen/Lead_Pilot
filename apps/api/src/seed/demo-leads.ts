/**
 * The demo workspace's leads: every person and company is invented, and every address uses a domain
 * that is reserved or clearly fake. One lead per person (no "+1, +2" copies), a realistic mix of
 * tiers and countries, and a day offset so the Overview has three weeks of history to show.
 */
export interface DemoLead {
  /** Days before today the lead arrived (0 = today). */
  daysAgo: number;
  payload: Record<string, string>;
}

const lead = (daysAgo: number, payload: Record<string, string>): DemoLead => ({ daysAgo, payload });

export const DEMO_LEADS: DemoLead[] = [
  // Clear fits: a logistics company in a target country, a budget or a date, a work address.
  lead(0, {
    name: 'Mia Tran',
    email: 'mia.tran@acme-logistics.com',
    company: 'Acme Logistics',
    country: 'US',
    jobTitle: 'Head of Logistics',
    message:
      'We need to replace our tracking tool this quarter. Budget is approved, can we book a demo?',
    budget: '$20k-50k',
    timeline: 'This quarter',
  }),
  lead(0, {
    name: 'Lukas Becker',
    email: 'lukas.becker@brightlane-logistics.com',
    company: 'Brightlane Logistics',
    country: 'DE',
    jobTitle: 'Head of Operations',
    message:
      'Looking for software to manage 40 trucks. We want to start within a month, please send pricing.',
    budget: 'Approved',
    timeline: 'Within a month',
  }),
  lead(1, {
    name: 'Nguyễn Văn An',
    email: 'an.nguyen@vietfreight.com',
    company: 'VietFreight',
    country: 'VN',
    jobTitle: 'CTO',
    message: 'Our team of 60 needs a platform for shipments. Please send pricing and a demo slot.',
    budget: '$10k',
    timeline: 'This quarter',
  }),
  lead(1, {
    name: 'Olivia Grant',
    email: 'olivia.grant@harbourline-freight.co.uk',
    company: 'Harbourline Freight',
    country: 'GB',
    jobTitle: 'VP Operations',
    message: 'We run 3 warehouses and lose hours on manual dispatch. Can we see a demo next week?',
    budget: '£30k',
    timeline: 'Next month',
  }),
  lead(2, {
    name: 'Daniel Okafor',
    email: 'd.okafor@maplecargo.ca',
    company: 'Maple Cargo',
    country: 'CA',
    jobTitle: 'Director of Supply Chain',
    message:
      'Evaluating three vendors for route planning, decision in 3 weeks. Please send pricing.',
    budget: 'Approved',
    timeline: 'Within a month',
  }),
  lead(3, {
    name: 'Trần Thị Mai',
    email: 'mai.tran@saigon-shipping.vn',
    company: 'Saigon Shipping',
    country: 'VN',
    jobTitle: 'Operations Manager',
    message:
      'Chúng tôi cần thay hệ thống theo dõi container trong quý này. Xin báo giá và lịch demo.',
    budget: '500 triệu',
    timeline: 'This quarter',
  }),
  lead(4, {
    name: 'Sofia Martins',
    email: 'sofia@northpoint-logistics.com',
    company: 'Northpoint Logistics',
    country: 'US',
    jobTitle: 'COO',
    message: 'Growing from 80 to 150 drivers this year. Need dispatch software, budget set aside.',
    budget: '$40k',
    timeline: 'This quarter',
  }),
  lead(6, {
    name: 'Jonas Weber',
    email: 'jonas.weber@rheinfracht.de',
    company: 'Rheinfracht',
    country: 'DE',
    jobTitle: 'Head of IT',
    message: 'We want to connect our TMS to your platform. Please send API docs and pricing.',
    budget: '€25k',
    timeline: 'Next month',
  }),
  lead(8, {
    name: 'Emily Chen',
    email: 'emily.chen@pacificbridge-freight.com',
    company: 'Pacific Bridge Freight',
    country: 'US',
    jobTitle: 'Logistics Director',
    message: 'Book a demo please. We ship 2,000 containers a month and need better tracking.',
    budget: '$50k+',
    timeline: 'This quarter',
  }),
  lead(11, {
    name: 'Lê Hoàng Nam',
    email: 'nam.le@mekong-express.vn',
    company: 'Mekong Express',
    country: 'VN',
    jobTitle: 'CEO',
    message: 'Need a quote for 30 users, want to go live before Tet.',
    budget: '$15k',
    timeline: 'Within a month',
  }),
  lead(14, {
    name: 'Hannah Fischer',
    email: 'h.fischer@alpenspedition.de',
    company: 'Alpen Spedition',
    country: 'DE',
    jobTitle: 'Managing Director',
    message: 'Please call me about pricing for our fleet of 55 trucks.',
    budget: 'Approved',
    timeline: 'This quarter',
  }),
  lead(17, {
    name: 'Marcus Reid',
    email: 'marcus.reid@bluewater-freight.com',
    company: 'Bluewater Freight',
    country: 'US',
    jobTitle: 'VP Supply Chain',
    message: 'We are replacing spreadsheets for carrier booking. Demo this month?',
    budget: '$30k',
    timeline: 'This month',
  }),

  // A fit, but little said or no date: worth a follow-up.
  lead(0, {
    name: 'Priya Shah',
    email: 'priya@northwind-freight.com',
    company: 'Northwind Freight',
    country: 'GB',
    jobTitle: 'Operations Lead',
    message: 'Interested in learning how your product works.',
  }),
  lead(2, {
    name: 'Carlos Mendes',
    email: 'carlos@transmar-cargo.com',
    company: 'Transmar Cargo',
    country: 'CA',
    jobTitle: 'Fleet Manager',
    message: 'Do you integrate with Samsara? We might look at tools next year.',
  }),
  lead(3, {
    name: 'Phạm Quốc Bảo',
    email: 'bao.pham@hanoi-logistics.vn',
    company: 'Hanoi Logistics',
    country: 'VN',
    jobTitle: 'Planner',
    message: 'Gửi tôi tài liệu giới thiệu sản phẩm nhé.',
  }),
  lead(5, {
    name: 'Grace Lindqvist',
    email: 'grace@coldchain-partners.com',
    company: 'Coldchain Partners',
    country: 'US',
    jobTitle: 'Analyst',
    message: 'Comparing tools for a report to my manager. What does it cost?',
  }),
  lead(7, {
    name: 'Tobias Krüger',
    email: 'tobias@elbe-logistik.de',
    company: 'Elbe Logistik',
    country: 'DE',
    jobTitle: 'Team Lead Dispatch',
    message: 'Saw your post on LinkedIn, curious about the routing feature.',
  }),
  lead(9, {
    name: 'Aisha Rahman',
    email: 'aisha.rahman@crescent-supply.co.uk',
    company: 'Crescent Supply',
    country: 'GB',
    jobTitle: 'Procurement Manager',
    message: 'Please send a brochure. We review suppliers in spring.',
  }),
  lead(12, {
    name: 'Ethan Brooks',
    email: 'ethan@lakeshore-distribution.com',
    company: 'Lakeshore Distribution',
    country: 'US',
    jobTitle: 'Warehouse Manager',
    message: 'Can your system handle cross-docking?',
  }),
  lead(16, {
    name: 'Võ Minh Thư',
    email: 'thu.vo@danang-port-services.vn',
    company: 'Danang Port Services',
    country: 'VN',
    jobTitle: 'Business Analyst',
    message: 'Muốn tìm hiểu thêm về tính năng báo cáo.',
  }),

  // Outside the target: other industries or countries.
  lead(1, {
    name: 'Hana Ito',
    email: 'hana@corner-bakery.jp',
    company: 'Corner Bakery',
    country: 'JP',
    jobTitle: 'Owner',
    message: 'Do you have something for deliveries of a small bakery?',
  }),
  lead(4, {
    name: 'Tom Baker',
    email: 'tom.baker1987@gmail.com',
    country: 'AU',
    message: 'Hi, what is this?',
  }),
  lead(6, {
    name: 'Laura Rossi',
    email: 'laura@studio-rossi-design.it',
    company: 'Studio Rossi Design',
    country: 'IT',
    jobTitle: 'Founder',
    message: 'We are a design agency, could we resell your tool to clients?',
  }),
  lead(10, {
    name: 'Kevin Park',
    email: 'kevin.park.student@gmail.com',
    country: 'KR',
    jobTitle: 'Student',
    message: 'I am writing a thesis about logistics software, can I get a free account?',
  }),
  lead(13, {
    name: 'Ana Souza',
    email: 'ana@pixel-freelance.com.br',
    company: 'Pixel Freelance',
    country: 'BR',
    jobTitle: 'Freelancer',
    message: 'Looking for a cheap CRM for my side projects.',
  }),
  lead(15, {
    name: 'Ravi Kumar',
    email: 'ravi.kumar@yahoo.com',
    country: 'IN',
    message: 'Please share details.',
  }),
  lead(19, {
    name: 'Sarah Miller',
    email: 'sarah.miller@greenleaf-dental.com',
    company: 'Greenleaf Dental',
    country: 'US',
    jobTitle: 'Office Manager',
    message: 'Can we use this to schedule patient appointments?',
  }),

  // Spam and fakes: what nobody should have to read.
  lead(0, {
    name: 'SEO Expert www.rank-now-seo.com',
    email: 'seo.expert.deals@gmail.com',
    message: 'We can put your website on page 1 of Google in 7 days!!! Cheap price, reply now.',
  }),
  lead(2, {
    name: 'Prize Claim',
    email: 'claims.desk@gmail.com',
    message:
      'Congratulations you have won $1,000,000. Click here to claim: http://prize-claim.example',
  }),
  lead(5, {
    name: 'Crypto Growth',
    email: 'invest.now.crypto@outlook.com',
    message: 'Double your bitcoin in 24 hours, guaranteed returns, contact my telegram.',
  }),
  lead(9, {
    name: 'test test',
    email: 'test@mailtest-box.com',
    message: 'test',
  }),
  lead(12, {
    name: 'Backlinks Pro',
    email: 'backlinks.pro.offer@gmail.com',
    message: 'Buy 5000 high quality backlinks for only $49. Limited offer!!!',
  }),
  lead(18, {
    name: 'asdf',
    email: 'asdf@asdf-qwerty.net',
    message: 'asdfasdf',
  }),
  lead(20, {
    name: 'Loan Offer',
    email: 'fast.loans.today@gmail.com',
    message: 'Instant business loan approval, no credit check, reply with your bank details.',
  }),
];
