import { NextRequest, NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth/admin';
import { getSession } from '@/lib/auth/session';
import { getOrderByOrderId } from '@/lib/supabase/orders';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await params;
    const order = await getOrderByOrderId(orderId);
    
    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      );
    }

    // 訂單編號可被猜到：非本人、非管理員只回傳追蹤頁需要的欄位，不含個資
    const session = await getSession();
    const isOwner =
      session?.emailProven === true &&
      session.email.toLowerCase() === order.customer_email.toLowerCase();
    if (!isOwner && !(await getCurrentAdmin())) {
      const { id: _id, customer_name: _n, customer_phone: _p, customer_email: _e, notes: _o, ...publicOrder } = order;
      return NextResponse.json({ success: true, data: publicOrder });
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

















