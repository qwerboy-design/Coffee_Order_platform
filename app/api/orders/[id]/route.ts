import { NextRequest, NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth/admin';
import { getOrderById, updateOrderStatus } from '@/lib/supabase/orders';
import { updateOrderStatusSchema } from '@/lib/validation/schemas';
import { triggerStatusUpdatedWebhook } from '@/lib/n8n/webhook';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ success: false, error: '需要管理員權限' }, { status: 403 });
    }

    const order = await getOrderById(id);
    
    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: order });
  } catch (error) {
    console.error('Error fetching order:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch order' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ success: false, error: '需要管理員權限' }, { status: 403 });
    }

    const body = await request.json();
    const validatedData = updateOrderStatusSchema.parse(body);

    const order = await updateOrderStatus(
      id,
      validatedData.status,
      admin.email,
      validatedData.notes
    );

    // 觸發 N8N Webhook
    triggerStatusUpdatedWebhook({
      order_id: order.order_id,
      status: validatedData.status,
      updated_by: admin.email,
      notes: validatedData.notes,
    }).catch((error) => {
      console.error('Webhook error (non-blocking):', error);
    });

    return NextResponse.json({ success: true, data: order });
  } catch (error) {
    console.error('Error updating order:', error);
    
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        { success: false, error: 'Validation error', details: error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to update order' },
      { status: 500 }
    );
  }
}











