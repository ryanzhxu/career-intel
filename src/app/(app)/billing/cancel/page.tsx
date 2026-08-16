import { redirect } from 'next/navigation';

export default async function BillingCancelPage() {
  redirect('/settings');
}
