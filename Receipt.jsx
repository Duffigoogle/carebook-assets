import { Link, useParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';

export default function Receipt() {
  const { id } = useParams();
  const { data, loading, error } = useFetch('/payments/mine');
  if (loading) return <p>Loading receipt...</p>;
  if (error) return <p className="error">{error}</p>;
  const payment = data.payments.find((p) => p._id === id);
  if (!payment) return <p className="error">Receipt not found.</p>;

  return (
    <div className="card form">
      <h1>Payment receipt</h1>
      <p><strong>Reference:</strong> {payment.reference}</p>
      <p><strong>Doctor:</strong> Dr {payment.doctor?.name}</p>
      <p><strong>Appointment:</strong> {payment.appointment?.date} at {payment.appointment?.time}</p>
      <p><strong>Amount:</strong> ₦{(payment.amount / 100).toLocaleString('en-NG')}</p>
      <p><strong>Paid on:</strong> {new Date(payment.paidAt).toLocaleString('en-NG')}</p>
      <p><strong>Status:</strong> {payment.status}</p>
      <div className="row no-print">
        <button className="btn" onClick={() => window.print()}>Print or save as PDF</button>
        <Link className="btn secondary" to="/patient">Back</Link>
      </div>
    </div>
  );
}
