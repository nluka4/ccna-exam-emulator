import { useRef, useState } from 'react';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { importApi } from '../api/importApi';
import { ApiRequestError } from '../api/client';
import { ImportSummary } from '../types';

export function ImportQuestionsPage() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleUpload() {
    if (!file) return;
    setUploading(true);
    setError(null);
    setSummary(null);
    try {
      const result = await importApi.uploadCsv(file);
      setSummary(result);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <BackButton to="/" />
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Import Questions</h1>
        <p className="text-slate-400 mt-1">
          Upload a CSV of CCNA questions. Format:{' '}
          <code className="text-brand-300 text-xs">
            external_id,day_number,topic,question_type,question,option_a..f,correct_answers,explanation
          </code>
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div
          className="border-2 border-dashed border-ink-500 rounded-lg p-8 text-center hover:border-brand-500 transition-colors cursor-pointer"
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <p className="text-slate-300">{file ? file.name : 'Click to select a CSV file'}</p>
          <p className="text-slate-500 text-sm mt-1">or drag and drop</p>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={handleUpload} disabled={!file || uploading}>
            {uploading ? 'Uploading…' : 'Upload and Import'}
          </Button>
          {file && (
            <Button variant="ghost" onClick={() => setFile(null)} disabled={uploading}>
              Clear
            </Button>
          )}
        </div>

        {uploading && <LoadingSpinner label="Parsing and importing…" />}
        {error && <ErrorMessage message={error} />}
      </Card>

      {summary && (
        <Card className="p-6 space-y-4">
          <h2 className="font-semibold text-slate-100">Import Summary</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <SummaryStat label="Total Rows" value={summary.totalRows} />
            <SummaryStat label="Valid" value={summary.validRows} accent="text-brand-400" />
            <SummaryStat label="Invalid" value={summary.invalidRows} accent="text-red-400" />
            <SummaryStat label="Imported" value={summary.importedCount} accent="text-brand-400" />
          </div>

          {summary.errors.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-slate-300 mb-2">Row Errors</h3>
              <div className="max-h-64 overflow-y-auto border border-ink-600 rounded-lg divide-y divide-ink-700">
                {summary.errors.map((e, idx) => (
                  <div key={idx} className="px-3 py-2 text-sm flex gap-3">
                    <span className="text-slate-500 shrink-0">Row {e.row}</span>
                    <span className="text-red-300">{e.error}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function SummaryStat({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="bg-ink-700/50 rounded-lg p-3">
      <div className={`text-xl font-bold ${accent ?? 'text-slate-100'}`}>{value}</div>
      <div className="text-slate-400 text-xs mt-0.5">{label}</div>
    </div>
  );
}