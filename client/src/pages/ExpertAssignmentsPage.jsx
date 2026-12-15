import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { valuationApi } from '../api/client';
import { getPrimaryImage, replaceFailedImage } from '../utils/formatters';

export function ExpertAssignmentsPage() {
  const [listings, setListings] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    estimatedLow: '',
    estimatedHigh: '',
    conditionReport: '',
    authenticityOpinion: 'likely_authentic',
    notes: '',
  });
  const [message, setMessage] = useState('');

  useEffect(() => {
    valuationApi.getAssignments().then((d) => setListings(d.listings)).catch(console.error);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await valuationApi.submit({
        listingId: selected._id,
        estimatedLow: parseFloat(form.estimatedLow),
        estimatedHigh: parseFloat(form.estimatedHigh),
        conditionReport: form.conditionReport,
        authenticityOpinion: form.authenticityOpinion,
        notes: form.notes,
      });
      setMessage('Valuation submitted successfully');
      setSelected(null);
      const d = await valuationApi.getAssignments();
      setListings(d.listings);
    } catch (err) {
      setMessage(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-3xl">Expert Assignments</h1>
      <p className="mt-2 text-muted">Review items and submit valuations</p>

      {message && <p className="mt-4 text-sm text-gold">{message}</p>}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div className="space-y-4">
          {listings.map((l) => (
            <div
              key={l._id}
              onClick={() => setSelected(l)}
              className={`flex cursor-pointer gap-4 rounded-lg border p-4 transition ${selected?._id === l._id ? 'border-gold bg-gold/5' : 'border-ink/10 bg-white hover:border-gold/50'}`}
            >
              <img onError={replaceFailedImage} src={getPrimaryImage(l)} alt="" className="h-20 w-20 rounded object-cover" />
              <div>
                <h3 className="font-medium">{l.title}</h3>
                <p className="text-sm capitalize text-muted">{l.category} · {l.era}</p>
                <Link to={`/listings/${l._id}`} className="text-xs text-gold hover:underline" onClick={(e) => e.stopPropagation()}>View details</Link>
              </div>
            </div>
          ))}
          {!listings.length && <p className="text-muted">No pending assignments.</p>}
        </div>

        {selected && (
          <form onSubmit={handleSubmit} className="rounded-lg border border-ink/10 bg-white p-6 space-y-4">
            <h2 className="font-serif text-xl">Valuation: {selected.title}</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-muted">Estimate Low ($)</label>
                <input type="number" required value={form.estimatedLow} onChange={(e) => setForm({ ...form, estimatedLow: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="text-sm text-muted">Estimate High ($)</label>
                <input type="number" required value={form.estimatedHigh} onChange={(e) => setForm({ ...form, estimatedHigh: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="text-sm text-muted">Authenticity Opinion</label>
              <select value={form.authenticityOpinion} onChange={(e) => setForm({ ...form, authenticityOpinion: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="authentic">Authentic</option>
                <option value="likely_authentic">Likely Authentic</option>
                <option value="uncertain">Uncertain</option>
                <option value="likely_reproduction">Likely Reproduction</option>
                <option value="reproduction">Reproduction</option>
              </select>
            </div>
            <div>
              <label className="text-sm text-muted">Condition Report</label>
              <textarea required rows={4} value={form.conditionReport} onChange={(e) => setForm({ ...form, conditionReport: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="text-sm text-muted">Additional Notes</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded bg-ink py-2 text-white hover:bg-ink/90">Submit Valuation</button>
          </form>
        )}
      </div>
    </div>
  );
}
