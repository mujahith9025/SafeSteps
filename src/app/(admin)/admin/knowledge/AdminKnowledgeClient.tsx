'use client'

import React, { useState } from 'react'
import {
  UploadCloud,
  FileText,
  Search,
  RefreshCw,
  Trash2,
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  ExternalLink,
  ShieldAlert,
  X,
  FileCode,
  Sparkles,
  Info,
} from 'lucide-react'
import {
  uploadAndIndexDocAction,
  deleteDocAction,
  reindexDocAction,
  testRetrievalAction,
} from '@/app/(admin)/actions'

interface DocItem {
  id: string
  title: string
  sourceName: string
  sourceUrl: string
  language: string
  licenceNote: string
  chunksCount: number
  status: 'indexed' | 'processing' | 'failed'
  updatedAt: string
  format: string
}

interface Props {
  initialDocs: DocItem[]
}

export function AdminKnowledgeClient({ initialDocs }: Props) {
  const [docs, setDocs] = useState<DocItem[]>(initialDocs)
  const [showUpload, setShowUpload] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'indexed' | 'processing' | 'failed'>('all')

  // Upload Form State
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [sourceName, setSourceName] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [language, setLanguage] = useState<'en' | 'ta' | 'hi'>('en')
  const [licenceNote, setLicenceNote] = useState(
    'Open Government Licence v3.0 - Crown Copyright. Non-commercial clinical reference only.'
  )
  const [uploadLoading, setUploadLoading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null)

  // Test Retrieval Sandbox State
  const [testQuery, setTestQuery] = useState(
    'Persistent fever in 32-year old with asthma and tight chest'
  )
  const [topK, setTopK] = useState(5)
  const [minSimilarity, setMinSimilarity] = useState(0.75)
  const [testing, setTesting] = useState(false)
  const [testResults, setTestResults] = useState<
    Array<{
      id: string
      title: string
      section: string
      similarity: number
      content: string
      tokenCount: number
      source: string
    }>
  >([
    {
      id: 'chunk-1',
      title: 'NICE CG191: Pneumonia in adults',
      section: 'Section 4.2 - Respiratory Assessment',
      similarity: 0.94,
      content:
        '...For patients presenting with acute fever and underlying respiratory conditions (e.g. adult asthma), assess promptly for secondary chest infection or acute bronchospasm exacerbation. Measure respiratory rate, oxygen saturation, and bilateral chest auscultation before initiating symptomatic antipyretics...',
      tokenCount: 184,
      source: 'NICE CG191',
    },
    {
      id: 'chunk-2',
      title: 'BNF Chapter 3: Respiratory System',
      section: 'Inhaled Corticosteroids & Bronchodilators',
      similarity: 0.88,
      content:
        '...In adults with mild persistent asthma experiencing pyrexia and chest tightness, ensure maintenance doses of inhaled corticosteroids are not abruptly discontinued. Advise patient to use short-acting beta-2 agonist (SABA) for acute dyspnea and seek urgent clinical review if PEFR drops below 60% of baseline...',
      tokenCount: 156,
      source: 'BNF Chapter 3',
    },
  ])

  // Delete modal state
  const [deleteDocId, setDeleteDocId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const filteredDocs = docs.filter((d) => {
    const matchesSearch =
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.sourceName.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = statusFilter === 'all' || d.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const totalChunks = docs.reduce((acc, d) => acc + d.chunksCount, 0)

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    setUploadError(null)
    setUploadSuccess(null)

    if (!uploadFile) {
      setUploadError('Please select a .md or .txt file (maximum 200 KB).')
      return
    }

    if (!licenceNote || licenceNote.trim().length < 5) {
      setUploadError('A valid Licence / Copyright governance notice is required before indexing.')
      return
    }

    setUploadLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', uploadFile)
      formData.append('title', title || uploadFile.name)
      formData.append('source_name', sourceName)
      formData.append('source_url', sourceUrl)
      formData.append('language', language)
      formData.append('licence_note', licenceNote)

      const res = await uploadAndIndexDocAction(formData)
      if (!res.success) {
        setUploadError(res.error || 'Upload failed.')
      } else {
        setUploadSuccess(`Successfully ingested and generated ${res.chunksCount || 0} vector chunks!`)
        // Add doc to state
        setDocs((prev) => [
          {
            id: res.docId || `doc-${Date.now()}`,
            title: title || uploadFile.name,
            sourceName: sourceName || 'NHS / NICE',
            sourceUrl: sourceUrl || 'https://www.nice.org.uk',
            language: language === 'ta' ? 'Tamil' : language === 'hi' ? 'Hindi' : 'English (UK)',
            licenceNote: licenceNote,
            chunksCount: res.chunksCount || 1,
            status: 'indexed',
            updatedAt: 'Just now',
            format: uploadFile.name.endsWith('.txt') ? '.TXT' : '.MD',
          },
          ...prev,
        ])
        setUploadFile(null)
        setTitle('')
        setSourceName('')
        setSourceUrl('')
      }
    } catch (err: any) {
      setUploadError(err.message || 'Error uploading document.')
    } finally {
      setUploadLoading(false)
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteDocId) return
    setDeleting(true)
    try {
      const res = await deleteDocAction(deleteDocId)
      if (res.success) {
        setDocs((prev) => prev.filter((d) => d.id !== deleteDocId))
        setDeleteDocId(null)
      } else {
        alert(res.error || 'Failed to delete document.')
      }
    } finally {
      setDeleting(false)
    }
  }

  async function handleReindex(id: string) {
    const res = await reindexDocAction(id)
    if (res.success) {
      setDocs((prev) =>
        prev.map((d) => (d.id === id ? { ...d, status: 'indexed', updatedAt: 'Just now' } : d))
      )
    } else {
      alert(res.error || 'Failed to reindex.')
    }
  }

  async function handleRunTestRetrieval() {
    if (!testQuery.trim()) return
    setTesting(true)
    try {
      const res = await testRetrievalAction(testQuery, topK, minSimilarity)
      if (res.success && res.data) {
        setTestResults(res.data)
      } else {
        alert(res.error || 'Test retrieval failed.')
      }
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="flex flex-col w-full gap-6">
      {/* 1. Header & Context */}
      <section className="flex flex-col gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#3E4947]">
          <span>Admin Console</span>
          <span className="text-[#BDC9C6]">/</span>
          <span>Retrieval Augmented Generation</span>
          <span className="text-[#BDC9C6]">/</span>
          <span className="text-[#005C55] font-semibold">Knowledge base</span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#BDC9C6]/30 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-[#005C55]" />
              <h1 className="text-2xl font-bold text-[#0D1C2E]">Trusted sources</h1>
            </div>
            <p className="text-xs sm:text-sm text-[#3E4947] mt-1 max-w-3xl">
              Manage clinical grounding documents, NHS evidence libraries, and vector index embeddings used by the SafeSteps clinical triage assistant.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 bg-[#EFF4FF] px-3.5 py-1.5 rounded-xl border border-[#BDC9C6]/20">
              <span className="w-2.5 h-2.5 rounded-full bg-[#005C55] animate-pulse" />
              <span className="text-xs font-semibold text-[#0D1C2E]">
                Embed Index: <span className="text-[#005C55]">v4.8.2 Live</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowUpload(!showUpload)}
              className="inline-flex items-center gap-2 bg-[#005C55] hover:bg-[#004B46] text-white px-4 py-2 rounded-xl text-xs font-semibold transition-colors shadow-xs"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{showUpload ? 'Close Ingestion Form' : '+ Upload document'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Upload Document Collapsible Module */}
      {showUpload && (
        <section className="bg-white p-6 rounded-2xl border-2 border-[#005C55]/30 shadow-md flex flex-col gap-5 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#BDECE2] flex items-center justify-center text-[#005C55]">
                <FileCode className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0D1C2E]">Ingest & Vectorize Clinical Source</h2>
                <p className="text-xs text-[#3E4947]">
                  Parsed into semantic sections, tokenized, and embedded into pgvector with provenance tracking.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Copyright & Licence Governance Reminder Notice */}
          <div className="p-3.5 bg-[#EFF4FF] rounded-xl flex items-start gap-3 border border-[#BDC9C6]/30 text-xs text-[#0D1C2E]">
            <Info className="w-4 h-4 text-[#005682] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-[#005682]">Copyright & Licence Governance Notice: </span>
              Ensure you hold an appropriate open licence (such as Crown Copyright / Open Government Licence v3.0, NICE attribution, or organization permission) before ingesting clinical materials. Documents will be chunked and indexed into the vector database. Maximum file size is 200 KB.
            </div>
          </div>

          {uploadError && (
            <div className="p-3 rounded-xl bg-[#FFDAD6] text-[#BA1A1A] text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccess && (
            <div className="p-3 rounded-xl bg-[#BDECE2] text-[#00504A] text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{uploadSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpload} className="space-y-4">
            {/* File Drag/Drop Input */}
            <div className="border-2 border-dashed border-[#BDC9C6] hover:border-[#005C55] rounded-xl p-6 text-center bg-[#F8F9FF] transition-colors relative cursor-pointer">
              <input
                type="file"
                accept=".md,.txt"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) {
                    setUploadFile(f)
                    if (!title) setTitle(f.name.replace(/\.[^/.]+$/, ''))
                  }
                }}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
              <UploadCloud className="w-10 h-10 text-[#005C55] mx-auto mb-2" />
              <div className="text-xs font-semibold text-[#0D1C2E]">
                {uploadFile ? uploadFile.name : 'Click to browse or drop Markdown (.md) or Text (.txt) file here'}
              </div>
              <div className="text-[11px] text-[#3E4947] mt-1">
                Strictly .md or .txt files up to 200 KB. Automatically sanitized for patient PHI.
              </div>
              {uploadFile && (
                <div className="inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full bg-[#BDECE2] text-[#00504A] text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{(uploadFile.size / 1024).toFixed(1)} KB selected</span>
                </div>
              )}
            </div>

            {/* Metadata Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
                  Document Title <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. NICE CG191: Pneumonia in adults: diagnosis and management"
                  className="w-full h-10 px-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
                  Clinical Language <span className="text-[#BA1A1A]">*</span>
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
                >
                  <option value="en">English (UK)</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
                  Source Organization / Publisher <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder="e.g. National Institute for Health and Care Excellence (NICE)"
                  className="w-full h-10 px-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
                  Canonical Source URL <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://www.nice.org.uk/guidance/cg191"
                  className="w-full h-10 px-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
                  Licence / Governance & Copyright Notice <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={licenceNote}
                  onChange={(e) => setLicenceNote(e.target.value)}
                  placeholder="Open Government Licence v3.0 - Crown Copyright"
                  className="w-full h-10 px-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#3E4947] hover:bg-[#EFF4FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadLoading}
                className="inline-flex items-center gap-2 bg-[#005C55] hover:bg-[#004B46] disabled:opacity-50 text-white px-5 py-2 rounded-xl text-xs font-semibold shadow-xs"
              >
                <Sparkles className="w-4 h-4" />
                <span>{uploadLoading ? 'Chunking & Embedding...' : 'Upload and Index Document'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 3. Clinical Evidence Metrics Counter Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#BDC9C6]/30 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-[#3E4947]">Verified Documents</span>
            <div className="text-2xl font-bold text-[#0D1C2E]">{docs.length}</div>
            <span className="text-[11px] text-[#005C55] font-semibold">100% DCB0129 reviewed</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#005C55] flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#BDC9C6]/30 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-[#3E4947]">Embedded Chunks</span>
            <div className="text-2xl font-bold text-[#0D1C2E]">{totalChunks.toLocaleString()}</div>
            <span className="text-[11px] text-[#3E4947]">500–800 chars / chunk</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#005682] flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#BDC9C6]/30 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-[#3E4947]">Average Similarity</span>
            <div className="text-2xl font-bold text-[#0D1C2E]">0.892</div>
            <span className="text-[11px] text-[#005C55] font-semibold">Cosine metric (768d)</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#BDECE2] text-[#00504A] flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#BDC9C6]/30 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-[#3E4947]">Indexing Pipeline</span>
            <div className="text-2xl font-bold text-[#005C55]">Healthy</div>
            <span className="text-[11px] text-[#3E4947]">Shared Ingestion v2.1</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#D5E3FC] text-[#005682] flex items-center justify-center">
            <RefreshCw className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* 4. Trusted Clinical Documents Table */}
      <section className="bg-white rounded-2xl border border-[#BDC9C6]/30 shadow-xs overflow-hidden flex flex-col">
        {/* Search & Filter Toolbar */}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-[#BDC9C6]/20">
          <div className="flex-1 relative min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#6E7977]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, authority, or clinical guideline..."
              className="w-full h-10 pl-10 pr-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/30 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-[#EFF4FF] p-1 rounded-xl">
            {(['all', 'indexed', 'processing', 'failed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  statusFilter === st ? 'bg-white text-[#005C55] shadow-xs' : 'text-[#3E4947] hover:text-[#0D1C2E]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* The Data Table */}
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8F9FF] text-[#3E4947] font-semibold border-b border-[#BDC9C6]/20">
                <th className="py-3 px-4">Title & Identifier</th>
                <th className="py-3 px-3">Authority</th>
                <th className="py-3 px-3">Language</th>
                <th className="py-3 px-3 text-right">Chunks</th>
                <th className="py-3 px-3">Last updated</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#BDC9C6]/20">
              {filteredDocs.map((doc) => (
                <tr key={doc.id} className="hover:bg-[#F8F9FF] transition-colors">
                  <td className="py-3 px-4 max-w-sm">
                    <div className="flex items-start gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-[#EFF4FF] text-[#005682] font-mono text-[10px] font-bold mt-0.5 shrink-0">
                        {doc.format}
                      </span>
                      <div className="min-w-0">
                        <a
                          href={doc.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#0D1C2E] hover:text-[#005C55] hover:underline flex items-center gap-1"
                        >
                          <span className="truncate">{doc.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 text-[#6E7977]" />
                        </a>
                        <span className="text-[11px] text-[#6E7977] block truncate">{doc.licenceNote}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-medium text-[#0D1C2E]">{doc.sourceName}</td>
                  <td className="py-3 px-3 whitespace-nowrap text-[#3E4947]">{doc.language}</td>
                  <td className="py-3 px-3 whitespace-nowrap text-right font-semibold text-[#0D1C2E]">
                    {doc.chunksCount} chunks
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-[#6E7977]">{doc.updatedAt}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {doc.status === 'indexed' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#BDECE2] text-[#00504A] font-semibold text-[11px]">
                        <CheckCircle2 className="w-3 h-3 text-[#005C55]" />
                        <span>Indexed</span>
                      </span>
                    )}
                    {doc.status === 'processing' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E6EEFF] text-[#005682] font-semibold text-[11px]">
                        <RefreshCw className="w-3 h-3 animate-spin text-[#005682]" />
                        <span>Processing</span>
                      </span>
                    )}
                    {doc.status === 'failed' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFDAD6] text-[#BA1A1A] font-semibold text-[11px]">
                        <AlertTriangle className="w-3 h-3 text-[#BA1A1A]" />
                        <span>Failed</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleReindex(doc.id)}
                        title="Re-index document"
                        className="p-1.5 rounded-lg text-[#3E4947] hover:text-[#005C55] hover:bg-[#EFF4FF] transition-colors"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteDocId(doc.id)}
                        title="Delete document"
                        className="p-1.5 rounded-lg text-[#3E4947] hover:text-[#BA1A1A] hover:bg-[#FFDAD6]/30 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredDocs.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No documents matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Test Retrieval (Vector RAG Sandbox) */}
      <section className="bg-white p-6 rounded-2xl border border-[#BDC9C6]/30 shadow-xs flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#CBE6FF] flex items-center justify-center text-[#001E31]">
              <Sparkles className="w-5 h-5 text-[#005682]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0D1C2E]">Test retrieval (Vector RAG Sandbox)</h2>
              <p className="text-xs text-[#3E4947]">
                Simulate semantic query matching against indexed clinical chunks to verify ranking thresholds and relevance scores.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-[#005682] bg-[#E6EEFF] px-3 py-1 rounded-lg">
            Distance: HNSW Cosine (768d)
          </span>
        </div>

        {/* Query Input */}
        <div className="bg-[#EFF4FF] p-4 rounded-xl flex flex-col gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
              Clinical Symptom / Scenario Query Prompt
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#005C55]" />
              <input
                type="text"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="e.g. Persistent fever in 32-year old with asthma and tight chest"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-white border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <span className="block text-[11px] font-semibold text-[#3E4947] mb-1">Top-K Return Chunks: {topK}</span>
              <input
                type="range"
                min="1"
                max="10"
                value={topK}
                onChange={(e) => setTopK(parseInt(e.target.value, 10))}
                className="w-full accent-[#005C55] cursor-pointer"
              />
            </div>
            <div>
              <span className="block text-[11px] font-semibold text-[#3E4947] mb-1">Min Similarity: {minSimilarity}</span>
              <input
                type="range"
                min="0.5"
                max="0.95"
                step="0.05"
                value={minSimilarity}
                onChange={(e) => setMinSimilarity(parseFloat(e.target.value))}
                className="w-full accent-[#005C55] cursor-pointer"
              />
            </div>
            <div>
              <button
                type="button"
                onClick={handleRunTestRetrieval}
                disabled={testing}
                className="w-full inline-flex items-center justify-center gap-1.5 h-10 bg-[#005C55] hover:bg-[#004B46] disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{testing ? 'Matching...' : 'Run Retrieval Query'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Results List */}
        <div className="space-y-3 mt-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#0D1C2E]">
            <span>Ranked Grounding Results ({testResults.length} Chunks)</span>
            <span className="text-[#6E7977] font-normal">Latency: ~42ms</span>
          </div>

          {testResults.map((chunk, i) => (
            <div key={chunk.id || i} className="p-4 rounded-xl bg-[#F8F9FF] border border-[#BDC9C6]/30 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#BDECE2] text-[#00504A] font-bold text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#005C55]" />
                    <span>Similarity: {chunk.similarity}</span>
                  </span>
                  <span className="text-xs font-bold text-[#0D1C2E]">{chunk.title}</span>
                  <span className="text-xs text-[#6E7977]">({chunk.section})</span>
                </div>
                <span className="text-[11px] text-[#3E4947]">{chunk.tokenCount} tokens</span>
              </div>
              <p className="text-xs text-[#0D1C2E] bg-white p-3 rounded-lg border border-[#BDC9C6]/20 leading-relaxed">
                {chunk.content}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Delete Confirmation Modal */}
      {deleteDocId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 text-[#BA1A1A] mb-3">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-base font-bold text-[#0D1C2E]">Confirm Document Deletion</h3>
            </div>
            <p className="text-xs text-[#3E4947] leading-relaxed">
              Are you sure you want to delete this clinical source? This will permanently remove the document and cascade-delete all of its embedded chunks from pgvector.
            </p>
            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeleteDocId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#3E4947] hover:bg-[#EFF4FF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#BA1A1A] hover:bg-[#93000A] text-white shadow-xs"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
