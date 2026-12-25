import OrderTracker from '@/components/customer/OrderTracker';

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">訂單追蹤</h1>
      <OrderTracker orderId={id} />
    </div>
  );
}

















