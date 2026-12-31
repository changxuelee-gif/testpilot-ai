import { redirect } from 'next/navigation';

export default function ProjectReportRedirectPage({ params }: { params: { id: string; reportId: string } }) {
  redirect(`/reports/${params.reportId}`);
}
