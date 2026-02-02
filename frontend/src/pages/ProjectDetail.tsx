import { useState, useRef, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Upload, FileImage, Loader2, Trash2, Copy, Check,
  Pencil, X, Link2, Settings, MoreVertical, Key, Plus, AlertTriangle,
} from 'lucide-react'

import api from '../api/client'
import type { ProjectWithStats, FileWithAliases, Alias, ApiKey, ApiKeyWithSecret } from '../types'
import styles from './ProjectDetail.module.scss'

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
      <div className={styles.loading}>
        <Loader2 className={`${styles.loadingIcon} animate-spin`} />
      </div>
    )
  }

  if (!project) {
    return (
      <div className={styles.notFound}>
        <p className={styles.notFoundText}>Project not found</p>
        <Link to="/projects" className={styles.backLink}>Back to projects</Link>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Link to="/projects" className={styles.backBtn}>
            <ArrowLeft className={styles.backIcon} />
          </Link>
          <div>
            <h1 className={styles.projectTitle}>{project.name}</h1>
            <p className={styles.projectEndpoint}>/cdn/{project.endpoint}/</p>
          </div>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.headerMeta}>
            {project.file_count} file{project.file_count !== 1 ? 's' : ''} &middot; {formatBytes(project.total_size)}
          </span>
          <button
            onClick={() => {
              if (confirm('Delete this project and all its files?')) {
                deleteMutation.mutate()
              }
            }}
            className={styles.deleteBtn}
            title="Delete project"
          >
            <Trash2 className={styles.deleteIcon} />
          </button>
        </div>
      </div>

      {/* Upload Area */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`${styles.uploadArea} ${dragOver ? styles.dragOver : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className={styles.uploadHidden}
          onChange={handleFileSelect}
        />
        {uploading ? (
          <>
            <Loader2 className={`${styles.uploadSpinner} animate-spin`} />
            <p className={styles.uploadText}>Uploading files...</p>
          </>
        ) : (
          <>
            <Upload className={styles.uploadIcon} />
            <p className={styles.uploadText}>Drop files here or click to upload</p>
            <p className={styles.uploadHint}>Max 50 MB per file</p>
          </>
        )}
      </div>

      {/* Files List */}
      <div>
        <h2 className={styles.sectionTitle}>Files</h2>

        {!files || files.length === 0 ? (
          <div className={styles.emptyFiles}>
            <FileImage className={styles.emptyIcon} />
            <h3 className={styles.emptyTitle}>No files yet</h3>
            <p className={styles.emptyText}>Upload files to get started</p>
          </div>
        ) : (
          <div className={styles.fileList}>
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

      {/* API Keys */}
      <ApiKeysSection projectId={projectId!} />
    </div>
  )
}

function ApiKeysSection({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [newKeyName, setNewKeyName] = useState('')
  const [revealedKey, setRevealedKey] = useState<ApiKeyWithSecret | null>(null)
  const [copiedKey, setCopiedKey] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const { data: keys } = useQuery<ApiKey[]>({
    queryKey: ['apiKeys', projectId],
    queryFn: async () => (await api.get(`/api/projects/${projectId}/keys`)).data,
  })

  const createMutation = useMutation({
    mutationFn: async (name: string) =>
      (await api.post(`/api/projects/${projectId}/keys`, { name })).data as ApiKeyWithSecret,
    onSuccess: (data) => {
      setRevealedKey(data)
      setNewKeyName('')
      setShowCreate(false)
      queryClient.invalidateQueries({ queryKey: ['apiKeys', projectId] })
    },
  })

  const renameMutation = useMutation({
    mutationFn: async ({ keyId, name }: { keyId: string; name: string }) =>
      (await api.put(`/api/projects/${projectId}/keys/${keyId}`, { name })).data,
    onSuccess: () => {
      setRenamingId(null)
      queryClient.invalidateQueries({ queryKey: ['apiKeys', projectId] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (keyId: string) => {
      await api.delete(`/api/projects/${projectId}/keys/${keyId}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['apiKeys', projectId] })
    },
  })

  const copyKey = (key: string) => {
    navigator.clipboard.writeText(key)
    setCopiedKey(true)
    setTimeout(() => setCopiedKey(false), 2000)
  }

  return (
    <div>
      <div className={styles.apiKeysHeader}>
        <h2 className={styles.sectionTitle}>API Keys</h2>
        <button onClick={() => setShowCreate(true)} className={styles.apiKeysCreateBtn}>
          <Plus className={styles.smallIcon} />
          Create Key
        </button>
      </div>

      {/* Revealed key banner */}
      {revealedKey && (
        <div className={styles.keyReveal}>
          <div className={styles.keyRevealHeader}>
            <AlertTriangle className={styles.smallIcon} />
            <span>Copy your API key now. It won't be shown again.</span>
          </div>
          <div className={styles.keyRevealValue}>
            <code className={styles.keyCode}>{revealedKey.key}</code>
            <button onClick={() => copyKey(revealedKey.key)} className={styles.actionBtn}>
              {copiedKey ? <Check className={`${styles.actionIcon} ${styles.successIcon}`} /> : <Copy className={styles.actionIcon} />}
            </button>
          </div>
          <button onClick={() => setRevealedKey(null)} className={styles.keyRevealDismiss}>
            I've copied it
          </button>
        </div>
      )}

      {/* Create form */}
      {showCreate && (
        <div className={styles.keyCreateForm}>
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="Key name (e.g. CI/CD, Mobile App)"
            className={styles.aliasInput}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newKeyName.trim()) createMutation.mutate(newKeyName.trim())
              if (e.key === 'Escape') setShowCreate(false)
            }}
          />
          <button
            onClick={() => { if (newKeyName.trim()) createMutation.mutate(newKeyName.trim()) }}
            disabled={!newKeyName.trim() || createMutation.isPending}
            className={styles.aliasAddBtn}
          >
            {createMutation.isPending ? <Loader2 className={`${styles.smallIcon} animate-spin`} /> : 'Create'}
          </button>
          <button onClick={() => setShowCreate(false)} className={styles.cancelBtn}>
            <X className={styles.smallIcon} />
          </button>
        </div>
      )}

      {/* Keys list */}
      {keys && keys.length > 0 ? (
        <div className={styles.fileList}>
          {keys.map((k) => (
            <div key={k.id} className={styles.fileRow}>
              <div className={styles.fileMain}>
                <div className={styles.fileInfo}>
                  <Key className={styles.fileIcon} />
                  <div className={styles.fileDetails}>
                    {renamingId === k.id ? (
                      <div className={styles.renameRow}>
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className={styles.renameInput}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && renameValue.trim()) renameMutation.mutate({ keyId: k.id, name: renameValue.trim() })
                            if (e.key === 'Escape') setRenamingId(null)
                          }}
                        />
                        <button onClick={() => { if (renameValue.trim()) renameMutation.mutate({ keyId: k.id, name: renameValue.trim() }) }} className={styles.confirmBtn}>
                          <Check className={styles.smallIcon} />
                        </button>
                        <button onClick={() => setRenamingId(null)} className={styles.cancelBtn}>
                          <X className={styles.smallIcon} />
                        </button>
                      </div>
                    ) : (
                      <p className={styles.fileName}>{k.name}</p>
                    )}
                    <div className={styles.fileMeta}>
                      <span>{k.key_prefix}...</span>
                      <span>&middot;</span>
                      <span>{new Date(k.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
                <div className={styles.fileActions}>
                  <button
                    onClick={() => { setRenamingId(k.id); setRenameValue(k.name) }}
                    className={styles.actionBtn}
                    title="Rename"
                  >
                    <Pencil className={styles.actionIcon} />
                  </button>
                  <button
                    onClick={() => { if (confirm(`Delete API key "${k.name}"?`)) deleteMutation.mutate(k.id) }}
                    className={styles.actionBtn}
                    title="Delete"
                  >
                    <Trash2 className={styles.actionIcon} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !showCreate && (
          <div className={styles.emptyFiles}>
            <Key className={styles.emptyIcon} />
            <h3 className={styles.emptyTitle}>No API keys</h3>
            <p className={styles.emptyText}>Create an API key to access this project programmatically</p>
          </div>
        )
      )}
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
    <div className={styles.fileRow}>
      <div className={styles.fileMain}>
        <div className={styles.fileInfo}>
          <FileImage className={styles.fileIcon} />
          <div className={styles.fileDetails}>
            {renaming ? (
              <div className={styles.renameRow}>
                <input
                  type="text"
                  value={newFilename}
                  onChange={(e) => setNewFilename(e.target.value)}
                  className={styles.renameInput}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') renameMutation.mutate()
                    if (e.key === 'Escape') setRenaming(false)
                  }}
                />
                <label className={styles.keepAliasLabel}>
                  <input
                    type="checkbox"
                    checked={createAlias}
                    onChange={(e) => setCreateAlias(e.target.checked)}
                    className={styles.keepAliasCheckbox}
                  />
                  Keep old URL
                </label>
                <button onClick={() => renameMutation.mutate()} className={styles.confirmBtn}>
                  <Check className={styles.smallIcon} />
                </button>
                <button onClick={() => setRenaming(false)} className={styles.cancelBtn}>
                  <X className={styles.smallIcon} />
                </button>
              </div>
            ) : (
              <p className={styles.fileName}>{file.served_filename}</p>
            )}
            <div className={styles.fileMeta}>
              <span>{formatBytes(file.size_bytes)}</span>
              {file.mime_type && <><span>&middot;</span><span>{file.mime_type}</span></>}
              {file.aliases.length > 0 && (
                <><span>&middot;</span><span>{file.aliases.length} alias{file.aliases.length !== 1 ? 'es' : ''}</span></>
              )}
            </div>
          </div>
        </div>

        <div className={styles.fileActions}>
          <button onClick={copyUrl} className={styles.actionBtn} title="Copy CDN URL">
            {copied ? <Check className={`${styles.actionIcon} ${styles.successIcon}`} /> : <Copy className={styles.actionIcon} />}
          </button>
          <div className={styles.menuWrapper}>
            <button onClick={() => setShowMenu(!showMenu)} className={styles.actionBtn}>
              <MoreVertical className={styles.actionIcon} />
            </button>
            {showMenu && (
              <>
                <div className={styles.menuBackdrop} onClick={() => setShowMenu(false)} />
                <div className={styles.menu}>
                  <button
                    onClick={() => { setRenaming(true); setShowMenu(false) }}
                    className={styles.menuItem}
                  >
                    <Pencil className={styles.menuIcon} /> Rename
                  </button>
                  <button
                    onClick={() => { setShowAliases(!showAliases); setShowMenu(false) }}
                    className={styles.menuItem}
                  >
                    <Link2 className={styles.menuIcon} /> Aliases
                  </button>
                  <a
                    href={cdnUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.menuItem}
                    onClick={() => setShowMenu(false)}
                  >
                    <Settings className={styles.menuIcon} /> Open file
                  </a>
                  <hr className={styles.menuDivider} />
                  <button
                    onClick={() => {
                      if (confirm('Delete this file?')) deleteMutation.mutate()
                      setShowMenu(false)
                    }}
                    className={styles.menuItemDanger}
                  >
                    <Trash2 className={styles.menuIcon} /> Delete
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Aliases panel */}
      {showAliases && (
        <div className={styles.aliasPanel}>
          <p className={styles.aliasTitle}>Aliases (alternative URLs)</p>

          {aliases && aliases.length > 0 ? (
            <div className={styles.aliasList}>
              {aliases.map((alias) => (
                <div key={alias.id} className={styles.aliasRow}>
                  <span className={styles.aliasName}>/cdn/{endpoint}/{alias.alias_name}</span>
                  <button
                    onClick={() => deleteAliasMutation.mutate(alias.id)}
                    className={styles.aliasDeleteBtn}
                  >
                    <X className={styles.aliasDeleteIcon} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.aliasEmpty}>No aliases yet</p>
          )}

          <div className={styles.aliasAdd}>
            <input
              type="text"
              value={newAlias}
              onChange={(e) => setNewAlias(e.target.value)}
              placeholder="alias-name.jpg"
              className={styles.aliasInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newAlias.trim()) addAliasMutation.mutate()
              }}
            />
            <button
              onClick={() => { if (newAlias.trim()) addAliasMutation.mutate() }}
              disabled={!newAlias.trim() || addAliasMutation.isPending}
              className={styles.aliasAddBtn}
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
