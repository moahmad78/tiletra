export interface FAQCategory {
  id: string;
  name: string;
}

export interface FAQItem {
  id: string;
  categoryId: string;
  question: string;
  answer: string;
}

export const INTRIHUB_FAQS: FAQItem[] = [
  { id: "del-1", categoryId: "delivery", question: "When will my order arrive?", answer: "You see the delivery time on each item. At checkout, take the soonest time or pick a day and a 2-hour slot." },
  { id: "del-2", categoryId: "delivery", question: "Do you deliver outside Bengaluru?", answer: "Yes. We deliver across India. Outside Bengaluru it usually takes 3 to 7 business days." },
  { id: "del-3", categoryId: "delivery", question: "How much is delivery?", answer: "You see the delivery charge in your bill before you pay. There is no minimum order." },
  { id: "del-4", categoryId: "delivery", question: "Do you unload at the site?", answer: "The driver leaves items at the kerb or on the ground floor. Need help to carry them up? Ask us before delivery." },
  { id: "ord-2", categoryId: "orders", question: "How can I pay?", answer: "UPI, card, net banking or cash on delivery. Cash on delivery depends on the item and your pincode." },
  { id: "ord-3", categoryId: "orders", question: "Can I get a GST bill?", answer: "Yes. Add your GST number in your account before you order." },
  { id: "ord-4", categoryId: "orders", question: "Can I cancel an order?", answer: "Yes, until the shop sends it or the cancel time ends. Open the order and tap Cancel order." },
  { id: "ord-0", categoryId: "orders", question: "What is IntriHub's official website?", answer: "Only www.intrihub.com. We have nothing to do with other sites that use a similar name." },
  { id: "ret-1", categoryId: "returns", question: "What if something arrives broken?", answer: "Send photos or a video within 48 hours on WhatsApp to 70901 20211. We replace it free or refund it." },
  { id: "ret-2", categoryId: "returns", question: "Can I return an item?", answer: "Yes, full unopened boxes within 7 days of delivery. Opened boxes cannot come back." },
  { id: "ret-3", categoryId: "returns", question: "When do I get my refund?", answer: "After we check the returned items, we send the money back the way you paid, within 3 to 5 business days." },
  { id: "blk-1", categoryId: "bulk", question: "Do you give a bulk price?", answer: "Yes. Many items get cheaper as you add more. For a big list, send it to us and we call you back with a price." },
  { id: "blk-2", categoryId: "bulk", question: "Can I see a sample first?", answer: "Ask us on WhatsApp at 70901 20211. We tell you which samples we can send." },
  { id: "ven-1", categoryId: "vendor", question: "How do I sell on IntriHub?", answer: "Apply at intrihub.com/vendor/apply with your shop details. We check them and give you access." },
  { id: "ven-2", categoryId: "vendor", question: "When do sellers get paid?", answer: "Every week, straight to your checked bank account." },
];
