import { createAdminClient } from '@/lib/supabase/admin';
import { getRequestUser } from '@/lib/request-user';
import { getBranchWhatsAppCredentials, sendBulkWhatsApp } from '@/lib/whatsapp';
import { templateNameForMessageType } from '@/lib/whatsapp-templates';
import { NextRequest, NextResponse } from 'next/server';
import { BroadcastAudience } from '@/lib/types';

export async function POST(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();

  // Verify user is super_admin or bishop
  const { data: profile } = await admin
    .from('profiles')
    .select('role, branch_id')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || !['super_admin', 'bishop'].includes(profile.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const {
    title,
    message,
    image_url,
    audience,
    message_type,
    branch_id,
    created_by,
    send_now,
    scheduled_at,
    template_name,
    template_language,
  } = body;

  if (!title || !message || !audience || !branch_id) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  // Get recipients based on audience
  const recipients = await getRecipients(admin, audience as BroadcastAudience, branch_id);

  if (!send_now) {
    // Save as scheduled
    const { error } = await admin.from('broadcasts').insert({
      title,
      message,
      image_url,
      audience,
      message_type,
      status: 'scheduled',
      recipients_count: recipients.length,
      branch_id,
      created_by,
      scheduled_at,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, scheduled: true, recipients: recipients.length });
  }

  // Send now
  let results;
  try {
    const credentials = await getBranchWhatsAppCredentials(admin, branch_id);
    results = await sendBulkWhatsApp({
      recipients,
      message,
      imageUrl: template_name ? undefined : image_url || undefined,
      phoneNumberId: credentials.phoneNumberId,
      accessToken: credentials.accessToken,
      templateName: template_name || templateNameForMessageType(message_type),
      templateLanguage: template_language || 'en_US',
    });
  } catch (error) {
    // Save as failed
    await admin.from('broadcasts').insert({
      title,
      message,
      image_url,
      audience,
      message_type,
      status: 'failed',
      recipients_count: recipients.length,
      branch_id,
      created_by,
    });

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to send messages' },
      { status: 500 }
    );
  }

  const successCount = results.filter((r) => r.success).length;

  // Save broadcast record
  await admin.from('broadcasts').insert({
    title,
    message,
    image_url,
    audience,
    message_type,
    status: 'sent',
    recipients_count: successCount,
    branch_id,
    created_by,
    sent_at: new Date().toISOString(),
  });

  return NextResponse.json({
    success: true,
    sent: successCount,
    failed: results.length - successCount,
    total: results.length,
  });
}

async function getRecipients(
  adminClient: ReturnType<typeof createAdminClient>,
  audience: BroadcastAudience,
  branchId: string
): Promise<{ phone_number: string; full_name: string }[]> {
  const recipients: { phone_number: string; full_name: string }[] = [];

  if (audience === 'all' || audience === 'new_believers') {
    const { data } = await adminClient
      .from('new_believers')
      .select('phone_number, full_name')
      .eq('branch_id', branchId);
    if (data) recipients.push(...data);
  }

  if (audience === 'all' || audience === 'first_timers') {
    const { data } = await adminClient
      .from('first_timers')
      .select('phone_number, full_name')
      .eq('branch_id', branchId)
      .eq('status', 'first_timer');
    if (data) recipients.push(...data);
  }

  if (audience === 'all' || audience === 'members') {
    const { data } = await adminClient
      .from('members')
      .select('phone_number, full_name')
      .eq('branch_id', branchId);
    if (data) recipients.push(...data);
  }

  // Deduplicate by phone number
  const seen = new Set<string>();
  return recipients.filter((r) => {
    const phone = (r.phone_number || '').replace(/\D/g, '');
    if (!phone || seen.has(phone)) return false;
    seen.add(phone);
    return true;
  });
}
