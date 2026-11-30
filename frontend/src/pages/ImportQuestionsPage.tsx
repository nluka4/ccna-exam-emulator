import { DragEvent, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { importApi } from '../api/importApi';
import { ApiRequestError } from '../api/client';
import { ArchiveCommitResult, ArchivePreview, ArchivePreviewRow, ImportSummary } from '../types';
import { BackButton } from '../components/BackButton';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { domainLabel, INELIGIBLE_REASON_LABELS, QUESTION_TYPE_LABELS } from '../utils/ccna';

type RowFilter = 'ALL' | 'WARNINGS' | 'ERROR' | 'DUPLICATE' | 'INELIGIBLE';

function isZip(file: File | null) {
  return Boolean(file && file.name.toLowerCase().endsWith('.zip'));
}

export function ImportQuestionsPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<null | 'csv' | 'upload' | 'commit'>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [preview, setPreview] = useState<ArchivePreview | null>(null);
  const [result, setResult] = useState<ArchiveCommitResult | null>(null);

  function reset() {
    setSummary(null); setPreview(null); setResult(null); setError(null); setProgress(0);
  }
  function chooseFile(next: File | null) {
    if (preview && !result) void importApi.discardArchive(preview.token).catch(() => undefined);
    reset(); setFile(next);
  }
  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    chooseFile(event.dataTransfer.files[0] ?? null);
  }

  async function uploadCsv() {
    if (!file) return;
    setBusy('csv'); reset();
    try { setSummary(await importApi.uploadCsv(file)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'Import failed'); }
    finally { setBusy(null); }
  }

  async function previewArchive() {
    if (!file) return;
    setBusy('upload'); reset();
    try { setPreview(await importApi.previewArchive(file, setProgress)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'The archive could not be validated'); }
    finally { setBusy(null); }
  }

  async function commitArchive() {
    if (!preview) return;
    setBusy('commit'); setError(null);
    try { setResult(await importApi.commitArchive(preview.token)); }
    catch (err) { setError(err instanceof ApiRequestError ? err.message : 'Import failed. You can retry safely.'); }
    finally { setBusy(null); }
  }

  async function discard() {
    if (preview) await importApi.discardArchive(preview.token).catch(() => undefined);
    chooseFile(null);
  }

  const zip = isZip(file);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <BackButton to="/" />
      <div><p className="text-xs font-bold uppercase tracking-wider text-brand-400">Question bank</p><h1 className="mt-1 text-3xl font-black text-white">Import Questions</h1><p className="mt-2 text-sm leading-6 text-slate-500">Import a course CSV, or a converted exam archive (<code className="text-slate-400">ccna_searchable_exams.zip</code>) with its CSVs and question/answer images. Archives are validated and previewed before anything is written.</p></div>
      <Card className="p-6">
        <div onDragOver={(event) => event.preventDefault()} onDrop={onDrop} onClick={() => inputRef.current?.click()} className="cursor-pointer rounded-2xl border-2 border-dashed border-ink-500 bg-ink-900/30 px-6 py-12 text-center transition hover:border-brand-500/70 hover:bg-brand-500/5">
          <input ref={inputRef} type="file" accept=".csv,text/csv,.zip,application/zip" className="hidden" onChange={(event) => { chooseFile(event.target.files?.[0] ?? null); event.target.value = ''; }} />
          <div className="text-3xl text-brand-400">↑</div><p className="mt-3 font-semibold text-slate-200">{file ? file.name : 'Drop a CSV or ZIP here or click to browse'}</p><p className="mt-1 text-xs text-slate-500">CSV: max 5 MB · ZIP archive: large files are streamed to the server</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {zip
            ? <Button onClick={() => void previewArchive()} disabled={!file || busy !== null || Boolean(preview)}>{busy === 'upload' ? 'Validating…' : 'Upload & Preview'}</Button>
            : <Button onClick={() => void uploadCsv()} disabled={!file || busy !== null}>{busy === 'csv' ? 'Importing…' : 'Validate & Import'}</Button>}
          {file && <Button variant="ghost" onClick={() => void discard()} disabled={busy !== null}>Clear</Button>}
          <a href="/questions-template.csv" download className="ml-auto text-sm font-semibold text-brand-400 hover:text-brand-300">Download CSV template</a>
        </div>
        <p className="mt-4 break-words rounded-xl bg-ink-900/50 p-3 font-mono text-[11px] leading-5 text-slate-500">CSV: external_id,day_number,topic,question_type,question,option_a,…,option_f,correct_answers,explanation<br />ZIP: Exam_X/exam_X.csv + Exam_X/images/*.png (+ optional review.csv, page_map.csv)</p>
        {busy === 'upload' && <div className="mt-4"><div className="h-2 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-brand-500 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div><p className="mt-2 text-xs text-slate-500">{progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : 'Extracting and validating on the server…'}</p></div>}
        {busy === 'csv' && <LoadingSpinner label="Parsing, validating, and importing…" />}
        {error && <div className="mt-4"><ErrorMessage message={error} /></div>}
      </Card>

      {summary && <CsvSummary summary={summary} />}
      {preview && !result && <ArchivePreviewPanel preview={preview} busy={busy === 'commit'} onCommit={() => void commitArchive()} onDiscard={() => void discard()} />}
      {result && <ArchiveResultPanel result={result} />}
    </div>
  );
}

function CsvSummary({ summary }: { summary: ImportSummary }) {
  return (
    <Card className="p-6">
      <h2 className="text-lg font-bold text-white">Import Summary</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Total rows" value={summary.totalRows} /><Stat label="Imported" value={summary.importedCount} good /><Stat label="Invalid" value={summary.invalidRows} bad /><Stat label="Batch" value={summary.batchId ? 'Saved' : '—'} /></div>
      {summary.validQuestions.length > 0 && <div className="mt-6"><h3 className="mb-2 text-sm font-semibold text-brand-300">Valid questions ({summary.validQuestions.length})</h3><div className="max-h-56 overflow-y-auto rounded-xl border border-ink-600">{summary.validQuestions.map((item) => <div key={`${item.row}-${item.externalId ?? item.question}`} className="border-b border-ink-700 px-4 py-3 text-sm last:border-b-0"><span className="mr-3 text-slate-500">Row {item.row}</span><span className="text-slate-300">Day {item.dayNumber} — {item.topic}</span><p className="mt-1 truncate text-xs text-slate-500">{item.question}</p></div>)}</div></div>}
      {summary.errors.length > 0 && <div className="mt-6"><h3 className="mb-2 text-sm font-semibold text-red-300">Invalid questions ({summary.errors.length})</h3><div className="max-h-64 overflow-y-auto rounded-xl border border-red-900/60">{summary.errors.map((item, index) => <div key={`${item.row}-${index}`} className="border-b border-red-950 px-4 py-3 text-sm last:border-b-0"><span className="mr-3 text-slate-500">Row {item.row}</span><span className="text-red-300">{item.error}</span></div>)}</div></div>}
    </Card>
  );
}

function ArchivePreviewPanel({ preview, busy, onCommit, onDiscard }: { preview: ArchivePreview; busy: boolean; onCommit: () => void; onDiscard: () => void }) {
  const [filter, setFilter] = useState<RowFilter>('WARNINGS');
  const types = Object.keys(preview.totals.byType).sort();
  const rows = useMemo(() => preview.rows.filter((row) => {
    if (filter === 'WARNINGS') return row.warnings.length > 0 || row.errors.length > 0;
    if (filter === 'ERROR') return row.status === 'ERROR';
    if (filter === 'DUPLICATE') return row.status === 'DUPLICATE';
    if (filter === 'INELIGIBLE') return row.status !== 'ERROR' && !row.mockEligible;
    return true;
  }), [preview.rows, filter]);

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-white">Archive Preview</h2><p className="mt-1 text-sm text-slate-500">{preview.fileName} · nothing has been imported yet</p></div><div className="flex gap-2"><Button variant="ghost" onClick={onDiscard} disabled={busy}>Discard</Button><Button onClick={onCommit} disabled={busy || preview.totals.newRows === 0}>{busy ? 'Importing…' : preview.totals.newRows === 0 ? 'Nothing new to import' : `Import ${preview.totals.newRows} new question(s)`}</Button></div></div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"><Stat label="Source rows" value={preview.totals.rows} /><Stat label="New" value={preview.totals.newRows} good /><Stat label="Already imported" value={preview.totals.duplicates} /><Stat label="Rejected rows" value={preview.totals.errors} bad={preview.totals.errors > 0} /><Stat label="With warnings" value={preview.totals.withWarnings} /><Stat label="Mock-eligible now" value={preview.totals.mockEligible} /></div>
      <p className="mt-3 text-xs text-slate-500">{preview.totals.questionImages} question images · {preview.totals.answerImages} answer images · review.csv {preview.sideFiles.reviewCsv ? 'found' : 'missing'} · page_map.csv {preview.sideFiles.pageMapCsv ? 'found' : 'missing'}. Already-imported questions are skipped so your edits are kept.</p>

      <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead><tr className="border-b border-ink-600 text-left text-slate-400"><th className="px-3 py-2 font-medium">Exam</th><th className="px-3 py-2 font-medium">Rows</th>{types.map((type) => <th key={type} className="px-3 py-2 font-medium">{QUESTION_TYPE_LABELS[type as keyof typeof QUESTION_TYPE_LABELS] ?? type}</th>)}<th className="px-3 py-2 font-medium">New</th><th className="px-3 py-2 font-medium">Duplicates</th><th className="px-3 py-2 font-medium">Rejected</th><th className="px-3 py-2 font-medium">Mock-eligible</th></tr></thead>
        <tbody>{preview.exams.map((exam) => <tr key={exam.exam} className="border-b border-ink-700/70"><td className="px-3 py-2 font-semibold text-slate-200">{exam.exam}</td><td className="px-3 py-2">{exam.rows}</td>{types.map((type) => <td key={type} className="px-3 py-2 text-slate-400">{exam.byType[type] ?? 0}</td>)}<td className="px-3 py-2 text-brand-300">{exam.newRows}</td><td className="px-3 py-2">{exam.duplicates}</td><td className={`px-3 py-2 ${exam.errors ? 'text-red-300' : ''}`}>{exam.errors}</td><td className="px-3 py-2">{exam.mockEligible}</td></tr>)}</tbody></table></div>

      {Object.keys(preview.totals.ineligibleByReason).length > 0 && <div className="mt-5"><h3 className="text-sm font-semibold text-slate-300">Not usable in the scored mock yet (by reason)</h3><div className="mt-2 flex flex-wrap gap-2">{Object.entries(preview.totals.ineligibleByReason).sort((a, b) => b[1] - a[1]).map(([code, count]) => <span key={code} className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-200">{INELIGIBLE_REASON_LABELS[code] ?? code}: {count}</span>)}</div><p className="mt-2 text-xs text-slate-500">These rows are still imported and can be fixed in the question bank.</p></div>}
      {preview.archiveWarnings.length > 0 && <div className="mt-5 rounded-xl border border-amber-700/40 bg-amber-950/20 p-4 text-sm text-amber-200"><strong>Archive warnings</strong><ul className="mt-2 list-disc space-y-1 pl-5">{preview.archiveWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}

      <div className="mt-6"><div className="mb-2 flex flex-wrap items-center gap-2">{(['WARNINGS', 'ERROR', 'INELIGIBLE', 'DUPLICATE', 'ALL'] as RowFilter[]).map((value) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${filter === value ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 text-slate-400'}`}>{{ WARNINGS: 'Rows with warnings', ERROR: 'Rejected', INELIGIBLE: 'Not mock-eligible', DUPLICATE: 'Duplicates', ALL: 'All rows' }[value]}</button>)}<span className="ml-auto text-xs text-slate-500">{rows.length} row(s)</span></div>
        <div className="max-h-[28rem] overflow-y-auto rounded-xl border border-ink-600">{rows.map((row) => <PreviewRow key={`${row.sourceFile}-${row.row}`} row={row} />)}{rows.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No rows in this view.</p>}</div></div>
    </Card>
  );
}

function PreviewRow({ row }: { row: ArchivePreviewRow }) {
  const status = row.status === 'ERROR' ? 'text-red-300' : row.status === 'DUPLICATE' ? 'text-slate-400' : 'text-brand-300';
  return (
    <div className="border-b border-ink-700 px-4 py-3 text-sm last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-mono text-xs text-slate-300">{row.externalId ?? `${row.sourceFile} row ${row.row}`}</span><span className={`text-xs font-semibold ${status}`}>{row.status === 'ERROR' ? 'Rejected' : row.status === 'DUPLICATE' ? 'Already imported (skipped)' : 'New'}</span>{row.questionType && <span className="text-xs text-slate-500">{QUESTION_TYPE_LABELS[row.questionType]}</span>}{row.status !== 'ERROR' && <span className="text-xs text-slate-500">{domainLabel(row.domain)}</span>}<span className="ml-auto text-xs text-slate-600">{row.sourceFile}:{row.row}</span></div>
      {row.questionPreview && <p className="mt-1 truncate text-xs text-slate-500">{row.questionPreview}</p>}
      {row.errors.map((message) => <p key={message} className="mt-1 text-xs text-red-300">✗ {message}</p>)}
      {row.warnings.map((message) => <p key={message} className="mt-1 text-xs text-amber-200/80">⚠ {message}</p>)}
      {row.status !== 'ERROR' && row.ineligibleReasons.map((reason) => <p key={reason.code} className="mt-1 text-xs text-slate-500">• Mock: {reason.message}</p>)}
    </div>
  );
}

function ArchiveResultPanel({ result }: { result: ArchiveCommitResult }) {
  return (
    <Card className="p-6">
      <h2 className="text-lg font-bold text-white">Archive Imported</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Source rows" value={result.totalRows} /><Stat label="Imported" value={result.importedCount} good /><Stat label="Skipped (already imported)" value={result.skippedDuplicates} /><Stat label="Not imported" value={result.failedCount} bad={result.failedCount > 0} /></div>
      <p className="mt-3 text-xs text-slate-500">{result.assetsStored} image(s) stored, {result.assetsKept} already present. Retrying the same archive is safe.</p>
      {result.failed.length > 0 && <div className="mt-5"><h3 className="mb-2 text-sm font-semibold text-red-300">Rows that could not be imported ({result.failed.length})</h3><div className="max-h-64 overflow-y-auto rounded-xl border border-red-900/60">{result.failed.map((item) => <div key={`${item.sourceFile}-${item.row}`} className="border-b border-red-950 px-4 py-3 text-sm last:border-b-0"><span className="mr-3 font-mono text-xs text-slate-400">{item.externalId ?? `${item.sourceFile} row ${item.row}`}</span><span className="text-red-300">{item.reason}</span></div>)}</div></div>}
      <div className="mt-5 flex flex-wrap gap-3"><Link to="/questions?origin=IMPORTED" className="text-sm font-semibold text-brand-400 hover:text-brand-300">Open imported questions →</Link><Link to="/questions?hasReviewFlags=true" className="text-sm font-semibold text-amber-300 hover:text-amber-200">Review OCR warnings →</Link><Link to="/mock" className="text-sm font-semibold text-brand-400 hover:text-brand-300">CCNA Mock Exam →</Link></div>
    </Card>
  );
}

function Stat({ label, value, good, bad }: { label: string; value: string | number; good?: boolean; bad?: boolean }) {
  return <div className="rounded-xl border border-ink-600 bg-ink-900/50 p-4"><div className={`text-xl font-black ${good ? 'text-brand-400' : bad ? 'text-red-400' : 'text-white'}`}>{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>;
}
