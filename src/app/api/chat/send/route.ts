import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getRequestUser } from '@/lib/request-user';
import { getBranchWhatsAppCredentials, sendWhatsAppMessage } from '@/lib/whatsapp';

export async function POST(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createAdminClient();

    const { data: profile } = await admin
      .from('profiles')
      .select('id, branch_id, role')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 401 });
    }

    const body = await req.json();
    const { person_id, person_type, phone_number, message, branch_id } = body;

    if (!person_id || !person_type || !phone_number || !message) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Send via WhatsApp Cloud API
    let waMessageId: string | null = null;
    let status = 'sent';

    try {
      const credentials = await getBranchWhatsAppCredentials(admin, profile.branch_id);
      const result = await sendWhatsAppMessage({
        to: phone_number,
        message,
        phoneNumberId: credentials.phoneNumberId,
        accessToken: credentials.accessToken,
      });
      waMessageId = result?.messages?.[0]?.id || null;
    } catch {
      status = 'failed';
    }

    // Store message in database
    const { data: chatMessage, error } = await admin
      .from('chat_messages')
      .insert({
        person_id,
        person_type,
        phone_number,
        direction: 'outbound',
        message,
        wa_message_id: waMessageId,
        status,
        branch_id: branch_id || profile.branch_id,
        sent_by: profile.id,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ chatMessage, waStatus: status });
  } catch (error) {
    console.error('Chat send error:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
