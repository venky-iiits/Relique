import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { listingApi, uploadApi } from '../api/client';
import { CATEGORIES } from '../utils/formatters';

export function SellerSubmitPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [draftId, setDraftId] = useState(id);
  const [existing, setExisting] = useState(null);
  useEffect(() => {
    if (!id) return;
    let active = true;
    listingApi.getOne(id).then(({ listing }) => {
      if (!active) return;
      if (!['draft', 'rejected'].includes(listing.status)) throw new Error('This item is no longer editable.');
      setForm(prev => Object.fromEntries(Object.keys(prev).map(key => [key, listing[key] ?? ''])));
      setExisting(listing);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [id]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'painting',
    era: '',
    origin: '',
    condition: 'good',
  });
  const [images, setImages] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    setImageFiles(files);
    setImages(files.map(file => URL.createObjectURL(file)));
  };

  useEffect(() => () => images.forEach(url => URL.revokeObjectURL(url)), [images]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const saveOnly = e.nativeEvent.submitter?.value === 'save';
      const { listing } = draftId ? await listingApi.update(draftId, form) : await listingApi.create(form);
      setDraftId(listing._id);

      if (imageFiles.length) {
        const uploaded = await uploadApi.images(imageFiles);
        const imageData = uploaded.files.map((f, i) => ({
          url: f.url,
          publicId: f.publicId,
          isPrimary: !listing.images?.length && i === 0,
        }));
        const saved = await uploadApi.attachImages(listing._id, imageData);
        setExisting(saved.listing);
        setImageFiles([]);
        setImages([]);
      }

      if (!saveOnly) await listingApi.submit(listing._id);
      navigate('/seller/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (id && !existing) return <p className="p-8">{error || 'Loading draft…'}</p>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-serif text-3xl">{id ? 'Revise item' : 'Submit Item'}</h1>
      {existing?.rejectionReason && <p className="mt-4 text-red-700">Review feedback · {existing.rejectionReason}</p>}
      {existing?.relistedFrom && <p className="mt-4">This new lot will go through expert review and price approval again. The previous auction stays unchanged.</p>}
      <p className="mt-2 text-muted">Provide details and evidence for admin review</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        {error && <p className="rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}

        <div>
          <label className="text-sm text-muted">Title</label>
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>

        <div>
          <label className="text-sm text-muted">Description</label>
          <textarea required rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-muted">Category</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2">
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm text-muted">Condition</label>
            <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2">
              <option value="excellent">Excellent</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="restored">Restored</option>
              <option value="damaged">Damaged</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-muted">Era / Period</label>
            <input value={form.era} onChange={(e) => setForm({ ...form, era: e.target.value })} placeholder="e.g. Victorian" className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
          </div>
          <div>
            <label className="text-sm text-muted">Origin</label>
            <input value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} placeholder="e.g. France" className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
          </div>
        </div>

        <div>
          <label className="text-sm text-muted">Images</label>
          {existing?.images?.length > 0 && <div className="my-2 flex flex-wrap gap-2">
            {existing.images.map(image => <img key={image._id} src={image.url} alt="Saved listing" className="h-20 w-20 rounded object-cover" />)}
          </div>}
          <input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" onChange={handleImageChange} className="mt-1 w-full" />
          {images.length > 0 && (
            <div className="mt-2 flex gap-2">
              {images.map((src, i) => (
                <img key={i} src={src} alt="" className="h-20 w-20 rounded object-cover" />
              ))}
            </div>
          )}
        </div>

        <button type="submit" value="save" disabled={loading} className="w-full rounded border py-3">Save draft</button>
        <button type="submit" value="submit" disabled={loading} className="w-full rounded bg-ink py-3 text-white hover:bg-ink/90 disabled:opacity-50">
          {loading ? 'Submitting...' : 'Submit for Review'}
        </button>
      </form>
    </div>
  );
}
