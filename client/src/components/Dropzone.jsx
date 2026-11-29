import { useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { formatExtensions } from '../lib/format.js';

export default function Dropzone({ acceptedExtensions, maxUploadMb, onFile }) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  }

  function handleChange(e) {
    const file = e.target.files?.[0];
    if (file) onFile(file);
    e.target.value = ''; // allow picking the same file again
  }

  return (
    <label
      htmlFor="recording"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-within:ring-2 focus-within:ring-indigo-300 ${
        dragging
          ? 'border-indigo-500 bg-indigo-50'
          : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50'
      }`}
    >
      <UploadCloud className={`h-10 w-10 ${dragging ? 'text-indigo-600' : 'text-slate-400'}`} />
      <p className="mt-3 font-medium">
        Drag and drop a class recording, or <span className="text-indigo-600 underline">choose a file</span>
      </p>
      <p className="mt-1 text-sm text-slate-500">
        {formatExtensions(acceptedExtensions)} · up to {maxUploadMb} MB
      </p>
      <input
        id="recording"
        type="file"
        accept={acceptedExtensions.join(',')}
        onChange={handleChange}
        className="sr-only"
      />
    </label>
  );
}
