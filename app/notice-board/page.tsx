'use client';

import { useEffect, useState, useMemo } from 'react';
import { useNoticeBoardStore } from '@/stores/notice-board-store';
import { useNotices, useNoticeMutations, filterNotices } from '@/hooks/use-notice-board';
import { useAuthStore } from '@/stores/auth-store';
import { PageLayout, PageHeader, PageContent } from '@/components/page-layout';
import { FilterBar } from '@/components/common/filter-bar';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NoticeBoard, NoticeBoardFormData } from '@/types/notice-board';
import {
  Plus,
  Search,
  Filter,
  Eye,
  Edit,
  Trash2,
  ExternalLink,
  Download,
  Clock,
  Calendar,
  Users,
  MessageSquare,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Loader2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { formatDate } from "@/lib/date-utils";
import { toast } from 'sonner';
import React from 'react';
import { NoticeBoardForm } from '@/components/notice-board/notice-board-form';
import { BannerManagement } from '@/components/banner/banner-management';
import { useConfirm } from "@/components/common/confirm-dialog"

// Priority colors with enhanced styling
const priorityColors = {
  low: 'bg-gradient-to-r from-teal-50 to-teal-100 text-teal-700 border-teal-200 shadow-sm dark:from-teal-900/30 dark:to-teal-800/30 dark:text-teal-300 dark:border-teal-800/50',
  medium: 'bg-gradient-to-r from-yellow-50 to-yellow-100 text-yellow-700 border-yellow-200 shadow-sm dark:from-yellow-900/30 dark:to-yellow-800/30 dark:text-yellow-300 dark:border-yellow-800/50',
  high: 'bg-gradient-to-r from-orange-50 to-orange-100 text-orange-700 border-orange-200 shadow-sm dark:from-orange-900/30 dark:to-orange-800/30 dark:text-orange-300 dark:border-orange-800/50',
  urgent: 'bg-gradient-to-r from-red-50 to-red-100 text-red-700 border-red-200 shadow-sm dark:from-red-900/30 dark:to-red-800/30 dark:text-red-300 dark:border-red-800/50',
};

// Type icons
const typeIcons = {
  text: MessageSquare,
  link: ExternalLink,
  file: Download,
};

export default function NoticeBoardPage() {
  const { confirm, dialog } = useConfirm()
  const { user } = useAuthStore();
  const {
    searchTerm,
    filters,
    isDialogOpen,
    currentNotice,
    setSearchTerm,
    setFilters,
    setDialogOpen,
    setEditNotice,
  } = useNoticeBoardStore();

  const canManageNotices = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin';

  // Managers see every notice; everyone else sees only published ones. The role is part of the query
  // key, so switching user changes the request rather than reusing a cached list.
  const { notices, pagination, isLoading } = useNotices({
    page: 1,
    limit: 10,
    ...(canManageNotices ? {} : { isPublished: true }),
    ...filters,
  });

  const filteredNotices = useMemo(() => filterNotices(notices, searchTerm), [notices, searchTerm]);

  const { deleteNotice, togglePublishNotice } = useNoticeMutations();

  const [selectedNotice, setSelectedNotice] = useState<NoticeBoard | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  // Creating a notice is admin-only on the server (`requireAccessLevel` -> INSUFFICIENT_ROLE), so the
  // control must use the same rule. It was `!!user`, which showed "Create Notice" to a normal_user,
  // let them fill the whole form, and then answered "Failed to create notice. Please try again." —
  // an instruction to retry something that can never succeed.
  const canCreateNotice = canManageNotices;
  
  // Check if user can delete/edit notices (super admin and department leads only)

  const handleViewNotice = (notice: NoticeBoard) => {
    setSelectedNotice(notice);
    setShowDetails(true);
  };

  const handleEditNotice = (notice: NoticeBoard) => {
    // Set the notice for editing and open the dialog
    setEditNotice(notice);
  };

  const handleDeleteNotice = async (id: string) => {
    if (await confirm({ title: 'Delete Notice', description: 'Are you sure you want to delete this notice? This action cannot be undone.' })) {
      try {
        await deleteNotice(id);
      } catch (error) {
        console.error('Failed to delete notice:', error);
        toast.error('Failed to delete notice. Please try again.');
      }
    }
  };

  const handleTogglePublish = async (id: string, currentStatus: boolean) => {
    try {
      await togglePublishNotice(id, !currentStatus);
    } catch (error) {
      console.error('Failed to toggle publish status:', error);
      toast.error('Failed to update publication status. Please try again.');
    }
  };

  const handleFilterChange = (key: string, value: any) => {
    const newFilters = { ...filters, [key]: value };
    
    // Clean filters: remove undefined, 'all', and empty values before API call
    const cleanFilters = Object.fromEntries(
      Object.entries(newFilters).filter(([_, v]) => v !== undefined && v !== 'all' && v !== '')
    );
    
    setFilters(cleanFilters as any);
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'urgent': return <AlertTriangle className="h-4 w-4" />;
      case 'high': return <AlertTriangle className="h-4 w-4" />;
      default: return null;
    }
  };

  const getStatusIcon = (notice: NoticeBoard) => {
    if (!notice.isActive) return <XCircle className="h-4 w-4 text-muted-foreground" />;
    if (!notice.isPublished) return <Clock className="h-4 w-4 text-yellow-500" />;
    if (notice.expiresAt && new Date(notice.expiresAt) < new Date()) {
      return <XCircle className="h-4 w-4 text-red-500" />;
    }
    return <CheckCircle className="h-4 w-4 text-green-500" />;
  };

  const renderNoticeCard = (notice: NoticeBoard) => {
    const TypeIcon = typeIcons[notice.type];
    const isExpired = notice.expiresAt && new Date(notice.expiresAt) < new Date();
    const isExpiringSoon = notice.expiresAt && new Date(notice.expiresAt) < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    return (
      <Card key={notice.id} className={`group hover:shadow-xl transition-all duration-300 hover:-translate-y-2 border shadow-lg ${
        notice.priority === 'urgent' 
          ? 'bg-gradient-to-br from-red-50 via-white to-red-50/30 border-red-200/60 hover:shadow-red-100/40 dark:from-red-950/40 dark:via-background dark:to-red-950/20 dark:border-red-800/40 dark:hover:shadow-red-900/40' 
          : notice.priority === 'high'
          ? 'bg-gradient-to-br from-orange-50 via-white to-orange-50/30 border-orange-200/60 hover:shadow-orange-100/40 dark:from-orange-950/40 dark:via-background dark:to-orange-950/20 dark:border-orange-800/40 dark:hover:shadow-orange-900/40'
          : notice.priority === 'medium'
          ? 'bg-gradient-to-br from-yellow-50 via-white to-yellow-50/30 border-yellow-200/60 hover:shadow-yellow-100/40 dark:from-yellow-950/40 dark:via-background dark:to-yellow-950/20 dark:border-yellow-800/40 dark:hover:shadow-yellow-900/40'
          : 'bg-gradient-to-br from-teal-50 via-white to-teal-50/30 border-teal-200/60 hover:shadow-teal-100/40 dark:from-teal-950/40 dark:via-background dark:to-teal-950/20 dark:border-teal-800/40 dark:hover:shadow-teal-900/40'
      }`}>
        <CardHeader className="pb-2 relative overflow-hidden">
          {/* Priority accent border */}
          <div className={`absolute top-0 left-0 right-0 h-1.5 ${
            notice.priority === 'urgent' ? 'bg-gradient-to-r from-red-500 to-red-600' :
            notice.priority === 'high' ? 'bg-gradient-to-r from-orange-500 to-orange-600' :
            notice.priority === 'medium' ? 'bg-gradient-to-r from-yellow-500 to-yellow-600' :
            'bg-gradient-to-r from-teal-500 to-teal-600'
          }`} />
          
          {/* Corner ribbon for urgent/expired notices */}
          {(notice.priority === 'urgent' || isExpired) && (
            <div className={`absolute top-2 right-2 px-2 py-1 text-xs font-bold text-white rounded-full shadow-sm ${
              isExpired ? 'bg-red-600' : 'bg-red-500'
            }`}>
              {isExpired ? 'EXPIRED' : 'URGENT'}
            </div>
          )}
          
          <div className="flex items-start justify-between mb-3">
            <div className="flex-1">
              {/* Header with type and priority */}
              <div className="flex items-center gap-2 mb-3">
                <div className={`p-2 rounded-lg shadow-sm ${
                  notice.type === 'text' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300' :
                  notice.type === 'link' ? 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300' :
                  'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300'
                }`}>
                  <TypeIcon className="h-4 w-4" />
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={`${priorityColors[notice.priority]} text-xs font-semibold shadow-sm`}>
                    {getPriorityIcon(notice.priority)}
                    <span className="ml-1 uppercase tracking-wide">{notice.priority}</span>
                  </Badge>
                  {getStatusIcon(notice)}
                  {!notice.isPublished && (
                    <Badge variant="secondary" className="bg-gray-200 text-foreground dark:bg-gray-800 dark:text-gray-300 text-xs font-semibold shadow-sm">
                      DRAFT
                    </Badge>
                  )}
                  {isExpiringSoon && !isExpired && (
                    <Badge className="bg-yellow-200 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300 text-xs font-semibold shadow-sm">
                      EXPIRING SOON
                    </Badge>
                  )}
                </div>
              </div>
              
              {/* Title */}
              <CardTitle className="text-xl font-bold line-clamp-2 cursor-pointer hover:text-teal-600 dark:hover:text-teal-400 transition-colors leading-tight mb-2" 
                        onClick={() => handleViewNotice(notice)}>
                {notice.title}
              </CardTitle>
              
              {/* Author and date info */}
              <div className="flex items-center gap-3 text-sm text-muted-foreground dark:text-gray-400 mb-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 bg-gradient-to-br from-teal-500 to-teal-600 rounded-full flex items-center justify-center text-white text-xs font-bold">
                    {notice.createdByName.charAt(0).toUpperCase()}
                  </div>
                  <span className="font-medium text-foreground dark:text-gray-200">{notice.createdByName}</span>
                  <span className="text-muted-foreground/60">•</span>
                  <span className="font-medium">{notice.createdByRole}</span>
                </div>
              </div>
            </div>
            
            {canManageNotices && (
              <div className="flex items-center gap-1 ml-3 opacity-70 group-hover:opacity-100 transition-opacity">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 p-0 hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-900/50 dark:hover:text-blue-400 transition-all shadow-sm"
                  onClick={() => handleEditNotice(notice)}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 p-0 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/50 dark:hover:text-red-400 transition-all shadow-sm"
                  onClick={() => handleDeleteNotice(notice.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        
        <CardContent className="space-y-4 pt-0">
          {/* Content preview */}
          <div className={`p-3 rounded-lg border ${
            notice.priority === 'urgent' 
              ? 'bg-red-50/50 border-red-100/80 dark:bg-red-950/20 dark:border-red-900/30' 
              : notice.priority === 'high'
              ? 'bg-orange-50/50 border-orange-100/80 dark:bg-orange-950/20 dark:border-orange-900/30'
              : notice.priority === 'medium'
              ? 'bg-yellow-50/50 border-yellow-100/80 dark:bg-yellow-950/20 dark:border-yellow-900/30'
              : 'bg-teal-50/50 border-teal-100/80 dark:bg-teal-950/20 dark:border-teal-900/30'
          }`}>
            <p className="text-sm text-foreground dark:text-gray-300 line-clamp-3 leading-relaxed">
              {notice.content}
            </p>
          </div>
          
          {/* Link/Attachment section */}
          {notice.linkUrl && (
            <div className="bg-gradient-to-r from-teal-50 to-teal-50 dark:from-teal-950/30 dark:to-teal-950/30 p-3 rounded-lg border border-teal-200 dark:border-teal-900/50 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <ExternalLink className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span className="text-sm font-semibold text-teal-800 dark:text-teal-300">Attachment</span>
              </div>
              <a 
                href={notice.linkUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 text-sm font-medium transition-colors hover:underline"
              >
                {notice.fileName || notice.linkUrl}
              </a>
            </div>
          )}

          {/* Tags section */}
          {notice.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {notice.tags.slice(0, 4).map((tag, index) => (
                <Badge key={index} variant="secondary" className="text-xs bg-gradient-to-r from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-700 hover:from-teal-100 hover:to-teal-200 dark:hover:from-teal-900/50 dark:hover:to-teal-800/50 transition-all shadow-sm">
                  #{tag}
                </Badge>
              ))}
              {notice.tags.length > 4 && (
                <Badge variant="secondary" className="text-xs bg-gradient-to-r from-teal-100 to-teal-200 dark:from-teal-900/50 dark:to-teal-800/50 text-teal-700 dark:text-teal-300 shadow-sm">
                  +{notice.tags.length - 4} more
                </Badge>
              )}
            </div>
          )}

          {/* Key metrics row */}
          <div className={`p-3 rounded-lg border shadow-sm ${
            notice.priority === 'urgent' 
              ? 'bg-gradient-to-r from-red-50/50 to-red-100/30 border-red-150/70 dark:from-red-950/20 dark:to-red-900/10 dark:border-red-900/30' 
              : notice.priority === 'high'
              ? 'bg-gradient-to-r from-orange-50/50 to-orange-100/30 border-orange-150/70 dark:from-orange-950/20 dark:to-orange-900/10 dark:border-orange-900/30'
              : notice.priority === 'medium'
              ? 'bg-gradient-to-r from-yellow-50/50 to-yellow-100/30 border-yellow-150/70 dark:from-yellow-950/20 dark:to-yellow-900/10 dark:border-yellow-900/30'
              : 'bg-gradient-to-r from-teal-50/50 to-teal-100/30 border-teal-150/70 dark:from-teal-950/20 dark:to-teal-900/10 dark:border-teal-900/30'
          }`}>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Calendar className={`h-3.5 w-3.5 ${
                    notice.priority === 'urgent' ? 'text-red-600 dark:text-red-400' :
                    notice.priority === 'high' ? 'text-orange-600 dark:text-orange-400' :
                    notice.priority === 'medium' ? 'text-yellow-600 dark:text-yellow-400' :
                    'text-teal-600 dark:text-teal-400'
                  }`} />
                  <span className="text-xs font-semibold text-muted-foreground dark:text-gray-400">PUBLISHED</span>
                </div>
                <p className="text-xs font-bold text-foreground dark:text-gray-200">
                  {formatDistanceToNow(new Date(notice.publishedAt || notice.createdAt), { addSuffix: true })}
                </p>
              </div>
              <div>
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Eye className={`h-3.5 w-3.5 ${
                    notice.priority === 'urgent' ? 'text-red-600 dark:text-red-400' :
                    notice.priority === 'high' ? 'text-orange-600 dark:text-orange-400' :
                    notice.priority === 'medium' ? 'text-yellow-600 dark:text-yellow-400' :
                    'text-green-600 dark:text-green-400'
                  }`} />
                  <span className="text-xs font-semibold text-muted-foreground dark:text-gray-400">VIEWS</span>
                </div>
                <p className="text-xs font-bold text-foreground dark:text-gray-200">{notice.viewCount}</p>
              </div>
              <div>
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Users className={`h-3.5 w-3.5 ${
                    notice.priority === 'urgent' ? 'text-red-600 dark:text-red-400' :
                    notice.priority === 'high' ? 'text-orange-600 dark:text-orange-400' :
                    notice.priority === 'medium' ? 'text-yellow-600 dark:text-yellow-400' :
                    'text-purple-600 dark:text-purple-400'
                  }`} />
                  <span className="text-xs font-semibold text-muted-foreground dark:text-gray-400">AUDIENCE</span>
                </div>
                <p className="text-xs font-bold text-foreground dark:text-gray-200 capitalize">
                  {notice.targetAudience === 'all' ? 'All Users' : notice.targetAudience}
                </p>
              </div>
            </div>
          </div>

          {/* Expiry warning */}
          {notice.expiresAt && (
            <div className={`p-2 rounded-lg border text-center ${
              isExpired 
                ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/30 dark:border-red-900/50 dark:text-red-400' 
                : isExpiringSoon 
                  ? 'bg-yellow-50 border-yellow-200 text-yellow-700 dark:bg-yellow-950/30 dark:border-yellow-900/50 dark:text-yellow-400'
                  : 'bg-green-50 border-green-200 text-green-700 dark:bg-green-950/30 dark:border-green-900/50 dark:text-green-400'
            }`}>
              <div className="flex items-center justify-center gap-1">
                <Clock className="h-3 w-3" />
                <span className="text-xs font-semibold">
                  {isExpired ? 'EXPIRED' : 'EXPIRES'} {formatDate(new Date(notice.expiresAt))}
                </span>
              </div>
            </div>
          )}

          {/* Management actions */}
          {canManageNotices && (
            <div className="pt-3 border-t border-border dark:border-gray-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {notice.targetDepartments && notice.targetDepartments.length > 0 && (
                  <Badge variant="outline" className="text-xs dark:border-gray-700 dark:text-gray-300">
                    {notice.targetDepartments.slice(0, 2).join(', ')}
                    {notice.targetDepartments.length > 2 && ` +${notice.targetDepartments.length - 2}`}
                  </Badge>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className={`transition-all shadow-sm font-semibold ${
                  notice.isPublished 
                    ? 'border-orange-300 text-orange-700 hover:bg-orange-50 hover:border-orange-400 dark:border-orange-700/50 dark:text-orange-400 dark:hover:bg-orange-950/30 dark:hover:border-orange-600' 
                    : 'border-green-300 text-green-700 hover:bg-green-50 hover:border-green-400 dark:border-green-700/50 dark:text-green-400 dark:hover:bg-green-950/30 dark:hover:border-green-600'
                }`}
                onClick={() => handleTogglePublish(notice.id, notice.isPublished)}
              >
                {notice.isPublished ? 'Unpublish' : 'Publish'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="animate-spin text-white" />
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex mt-4 items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Notice Board</h1>
            <p className="text-muted-foreground">
              Stay updated with company announcements and important information
            </p>
          </div>
          {canCreateNotice && (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create Notice
            </Button>
          )}
        </div>
      </PageHeader>

      <PageContent>
        {/* Tabs for Notice Board and Banner Management */}
        <Tabs defaultValue="notices" className="w-full">
          {canManageNotices ? (
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="notices">Notice Board</TabsTrigger>
              <TabsTrigger value="banners">Banner Management</TabsTrigger>
            </TabsList>
          ) : (
            <TabsList className="grid w-full grid-cols-1">
              <TabsTrigger value="notices">Notice Board</TabsTrigger>
            </TabsList>
          )}
          
          <TabsContent value="notices" className="space-y-6">
            {/* Filters and Search */}
            <div className="mb-6 space-y-4">
          {/* Notice Count Info */}
          {/* {canManageNotices && (
            <div className="bg-teal-50 border border-teal-200 rounded p-3 text-sm">
              <strong>Notices:</strong> Showing {filteredNotices.length} of {pagination?.totalCount || 0} notices
              <span className="ml-2 text-xs text-teal-600">
                (Including drafts - use filters to switch between published/unpublished)
              </span>
            </div>
          )} */}
          
          <FilterBar
            search={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search notices..."
            activeCount={[
              searchTerm !== "",
              !!filters.priority,
              !!filters.type,
              filters.isPublished !== undefined,
            ].filter(Boolean).length}
            onClear={() => {
              setSearchTerm("")
              handleFilterChange('priority', undefined)
              handleFilterChange('type', undefined)
              handleFilterChange('isPublished', undefined)
            }}
          >
            <div className="space-y-2">
              <Label className="text-sm font-medium">Priority</Label>
              <Select value={filters.priority || ''} onValueChange={(value) => {
                handleFilterChange('priority', value === 'all' || value === '' ? undefined : value)
              }}>
                <SelectTrigger><SelectValue placeholder="Priority" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Priorities</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Type</Label>
              <Select value={filters.type || ''} onValueChange={(value) => {
                handleFilterChange('type', value === 'all' || value === '' ? undefined : value)
              }}>
                <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="link">Link</SelectItem>
                  <SelectItem value="file">File</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Publication Status</Label>
              <Select
                value={filters.isPublished !== undefined ? filters.isPublished.toString() : ''}
                onValueChange={(value) => {
                  if (value === 'all') handleFilterChange('isPublished', undefined)
                  else if (value === 'true') handleFilterChange('isPublished', true)
                  else if (value === 'false') handleFilterChange('isPublished', false)
                }}
              >
                <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="true">Published</SelectItem>
                  <SelectItem value="false">Drafts</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FilterBar>
        </div>

        {/* Notices Grid */}
        {filteredNotices.length === 0 ? (
          <div className="text-center py-12">
            <MessageSquare className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">No notices found</h3>
            <p className="text-muted-foreground mb-4">
              {searchTerm ? 'Try adjusting your search terms.' : 'No notices have been published yet.'}
            </p>
                      {canCreateNotice && !searchTerm && (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create First Notice
            </Button>
          )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-8">
            {filteredNotices.map(renderNoticeCard)}
          </div>
        )}

            {/* Pagination */}
            {pagination && pagination.totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-4">
                <Button
                  variant="outline"
                  disabled={!pagination.hasPrevious}
                  onClick={() => handleFilterChange('page', pagination.currentPage - 1)}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {pagination.currentPage} of {pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  disabled={!pagination.hasNext}
                  onClick={() => handleFilterChange('page', pagination.currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </TabsContent>

          {/* Banner Management Tab */}
          {canManageNotices && (
            <TabsContent value="banners" className="space-y-6">
              <BannerManagement />
            </TabsContent>
          )}
        </Tabs>
      </PageContent>

      {/* Notice Details Dialog */}
      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          {selectedNotice && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {React.createElement(typeIcons[selectedNotice.type], { className: "h-5 w-5" })}
                  {selectedNotice.title}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={priorityColors[selectedNotice.priority]}>
                    {getPriorityIcon(selectedNotice.priority)}
                    <span className="ml-1 capitalize">{selectedNotice.priority}</span>
                  </Badge>
                  {getStatusIcon(selectedNotice)}
                  <span className="text-sm text-muted-foreground">
                    Published {formatDistanceToNow(new Date(selectedNotice.publishedAt || selectedNotice.createdAt), { addSuffix: true })}
                  </span>
                </div>

                <div className="prose max-w-none">
                  <p className="whitespace-pre-wrap">{selectedNotice.content}</p>
                </div>

                {selectedNotice.linkUrl && (
                  <div className="p-4 bg-muted/40 dark:bg-gray-800/50 rounded-lg">
                    <h4 className="font-medium mb-2 dark:text-gray-200">Attachment</h4>
                    <a 
                      href={selectedNotice.linkUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-teal-700 hover:text-teal-900 dark:text-teal-400 dark:hover:text-teal-300 flex items-center gap-2"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {selectedNotice.fileName || selectedNotice.linkUrl}
                    </a>
                  </div>
                )}

                {selectedNotice.tags.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">Tags</h4>
                    <div className="flex flex-wrap gap-1">
                      {selectedNotice.tags.map((tag, index) => (
                        <Badge key={index} variant="secondary">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t dark:border-gray-800 pt-4 text-sm text-muted-foreground dark:text-gray-400">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <strong className="dark:text-gray-200">Created by:</strong> {selectedNotice.createdByName}
                    </div>
                    <div>
                      <strong className="dark:text-gray-200">Views:</strong> {selectedNotice.viewCount}
                    </div>
                    <div>
                      <strong className="dark:text-gray-200">Target:</strong> <span className="capitalize">{selectedNotice.targetAudience}</span>
                    </div>
                    {selectedNotice.expiresAt && (
                      <div>
                        <strong className="dark:text-gray-200">Expires:</strong> {formatDate(new Date(selectedNotice.expiresAt))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create/Edit Notice Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        {/* overflow-hidden removed: it blocked DialogContent's own scroll, which the sticky
            header/footer depend on. Height cap comes from DialogContent's base classes. */}
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{currentNotice ? 'Edit Notice' : 'Create Notice'}</DialogTitle>
          </DialogHeader>
          <NoticeBoardForm />
        </DialogContent>
      </Dialog>
      {dialog}
    </PageLayout>
  );
}