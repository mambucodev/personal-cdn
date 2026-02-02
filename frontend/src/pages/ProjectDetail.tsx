import { useState, useRef, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Upload, FileImage, Loader2, Trash2, Copy, Check,
  Pencil, X, Link2, Settings, MoreVertical,
} from 'lucide-react'

import api from '../api/client'
import type { ProjectWithStats, FileWithAliases, Alias } from '../types'

const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

export function ProjectDetail() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)

  const { data: project, isLoading: loadingProject } = useQuery<ProjectWithStats>({
    queryKey: ['project', projectId],
    queryFn: async () => (await api.get(`/api/projects/${projectId}`)).data,
  })

  const { data: files, isLoading: loadingFiles } = useQuery<FileWithAliases[]>({
    queryKey: ['files', projectId],
    queryFn: async () => (await api.get(`/api/projects/${projectId}/files`)).data,
    enabled: !!projectId,
  })

  const deleteMutation = useMutation({
    mutationFn: async () => { await api.delete(`/api/projects/${projectId}`) },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      navigate('/projects')
    },
  })

  const uploadFiles = useCallback(async (fileList: FileList | globalThis.File[]) => {
    if (!projectId || fileList.length === 0) return
    setUploading(true)
    try {
      const formData = new FormData()
      for (const file of Array.from(fileList)) {
        formData.append('files', file)
      }
      await api.post(`/api/projects/${projectId}/files`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      queryClient.invalidateQueries({ queryKey: ['files', projectId] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    } catch {
      // Error handling could be improved with toast notifications
    } finally {
      setUploading(false)
    }
  }, [projectId, queryClient])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files.length > 0) {
      uploadFiles(e.dataTransfer.files)
    }
  }, [uploadFiles])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      uploadFiles(e.target.files)
      e.target.value = ''
    }
  }

  if (loadingProject || loadingFiles) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    )
  }

  if (!project) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Project not found</p>
        <Link to="/projects" className="text-primary-600 hover:underline mt-2 inline-block">
          Back to projects
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/projects" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>
            <p className="text-gray-500">/cdn/{project.endpoint}/</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">
            {project.file_count} file{project.file_count !== 1 ? 's' : ''} &middot; {formatBytes(project.total_size)}
          </span>
          <button
            onClick={() => {
              if (confirm('Delete this project and all its files?')) {
                deleteMutation.mutate()
              }
            }}
            className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
            title="Delete project"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Upload Area */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`bg-white rounded-lg border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
          dragOver ? 'border-primary-400 bg-primary-50' : 'border-gray-300 hover:border-primary-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />
        {uploading ? (
          <>
            <Loader2 className="w-12 h-12 text-primary-500 mx-auto mb-4 animate-spin" />
            <p className="text-gray-600">Uploading files...</p>
          </>
        ) : (
          <>
            <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600 mb-2">Drop files here or click to upload</p>
            <p className="text-sm text-gray-400">Max 50 MB per file</p>
          </>
        )}
      </div>

      {/* Files List */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Files</h2>

        {!files || files.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
            <FileImage className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No files yet</h3>
            <p className="text-gray-500">Upload files to get started</p>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 divide-y divide-gray-200">
            {files.map((file) => (
              <FileRow
                key={file.id}
                file={file}
                projectId={projectId!}
                endpoint={project.endpoint}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function FileRow({ file, projectId, endpoint }: { file: FileWithAliases; projectId: string; endpoint: string }) {
  const queryClient = useQueryClient()
  const [showMenu, setShowMenu] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [newFilename, setNewFilename] = useState(file.served_filename)
  const [createAlias, setCreateAlias] = useState(true)
  const [showAliases, setShowAliases] = useState(false)
  const [newAlias, setNewAlias] = useState('')
  const [copied, setCopied] = useState(false)

  const { data: aliases } = useQuery<Alias[]>({
    queryKey: ['aliases', file.id],
    queryFn: async () => (await api.get(`/api/files/${file.id}/aliases`)).data,
    enabled: showAliases,
  })

  const deleteMutation = useMutation({
    mutationFn: async () => { await api.delete(`/api/projects/${projectId}/files/${file.id}`) },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['files', projectId] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const renameMutation = useMutation({
    mutationFn: async () => {
      await api.put(`/api/projects/${projectId}/files/${file.id}`, {
        new_filename: newFilename,
        create_alias: createAlias,
      })
    },
    onSuccess: () => {
      setRenaming(false)
      queryClient.invalidateQueries({ queryKey: ['files', projectId] })
      queryClient.invalidateQueries({ queryKey: ['aliases', file.id] })
    },
  })

  const addAliasMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/api/files/${file.id}/aliases`, { alias_name: newAlias })
    },
    onSuccess: () => {
      setNewAlias('')
      queryClient.invalidateQueries({ queryKey: ['aliases', file.id] })
      queryClient.invalidateQueries({ queryKey: ['files', projectId] })
    },
  })

  const deleteAliasMutation = useMutation({
    mutationFn: async (aliasId: string) => { await api.delete(`/api/aliases/${aliasId}`) },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['aliases', file.id] })
      queryClient.invalidateQueries({ queryKey: ['files', projectId] })
    },
  })

  const cdnUrl = `/cdn/${endpoint}/${file.served_filename}`

  const copyUrl = () => {
    navigator.clipboard.writeText(window.location.origin + cdnUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <FileImage className="w-8 h-8 text-gray-400 shrink-0" />
          <div className="min-w-0">
            {renaming ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFilename}
                  onChange={(e) => setNewFilename(e.target.value)}
                  className="px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-primary-500"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') renameMutation.mutate()
                    if (e.key === 'Escape') setRenaming(false)
                  }}
                />
                <label className="flex items-center gap-1 text-xs text-gray-500">
                  <input
                    type="checkbox"
                    checked={createAlias}
                    onChange={(e) => setCreateAlias(e.target.checked)}
                    className="rounded"
                  />
                  Keep old URL
                </label>
                <button onClick={() => renameMutation.mutate()} className="p-1 text-green-600 hover:bg-green-50 rounded">
                  <Check className="w-4 h-4" />
                </button>
                <button onClick={() => setRenaming(false)} className="p-1 text-gray-400 hover:bg-gray-100 rounded">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <p className="font-medium text-gray-900 truncate">{file.served_filename}</p>
            )}
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>{formatBytes(file.size_bytes)}</span>
              {file.mime_type && <><span>&middot;</span><span>{file.mime_type}</span></>}
              {file.aliases.length > 0 && (
                <><span>&middot;</span><span>{file.aliases.length} alias{file.aliases.length !== 1 ? 'es' : ''}</span></>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button onClick={copyUrl} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Copy CDN URL">
            {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
          </button>
          <div className="relative">
            <button onClick={() => setShowMenu(!showMenu)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
              <MoreVertical className="w-4 h-4" />
            </button>
            {showMenu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
                <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-20 w-40">
                  <button
                    onClick={() => { setRenaming(true); setShowMenu(false) }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Pencil className="w-4 h-4" /> Rename
                  </button>
                  <button
                    onClick={() => { setShowAliases(!showAliases); setShowMenu(false) }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Link2 className="w-4 h-4" /> Aliases
                  </button>
                  <a
                    href={cdnUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                    onClick={() => setShowMenu(false)}
                  >
                    <Settings className="w-4 h-4" /> Open file
                  </a>
                  <hr className="my-1" />
                  <button
                    onClick={() => {
                      if (confirm('Delete this file?')) deleteMutation.mutate()
                      setShowMenu(false)
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Aliases panel */}
      {showAliases && (
        <div className="mt-3 ml-11 p-3 bg-gray-50 rounded-lg">
          <p className="text-xs font-medium text-gray-500 mb-2">Aliases (alternative URLs)</p>

          {aliases && aliases.length > 0 ? (
            <div className="space-y-1 mb-2">
              {aliases.map((alias) => (
                <div key={alias.id} className="flex items-center justify-between text-sm">
                  <span className="text-gray-700">/cdn/{endpoint}/{alias.alias_name}</span>
                  <button
                    onClick={() => deleteAliasMutation.mutate(alias.id)}
                    className="p-1 text-gray-400 hover:text-red-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400 mb-2">No aliases yet</p>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newAlias}
              onChange={(e) => setNewAlias(e.target.value)}
              placeholder="alias-name.jpg"
              className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-primary-500"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newAlias.trim()) addAliasMutation.mutate()
              }}
            />
            <button
              onClick={() => { if (newAlias.trim()) addAliasMutation.mutate() }}
              disabled={!newAlias.trim() || addAliasMutation.isPending}
              className="px-2 py-1 bg-primary-600 text-white text-sm rounded hover:bg-primary-700 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
