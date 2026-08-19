'use client';

import { useState, useEffect } from 'react';
import { formatDate } from "@/lib/date-utils";
import { PageLayout, PageHeader, PageContent } from '@/components/page-layout';
import { FilterBar } from '@/components/common/filter-bar';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { LoadingSpinner } from '@/components/loading-spinner';
import { toast } from 'sonner';
import { 
  Plus, 
  Search, 
  Filter, 
  Calendar,
  Users,
  Clock,
  FileText,
  MoreHorizontal,
  Edit,
  Trash2,
  Eye,
  CheckCircle,
  XCircle,
  Clock3,
  Archive,
  Building2,
  Loader2,
  BarChart3
} from 'lucide-react';
import { useMeetingMinutesList, useMeetingMinutesActions, useMeetingMinutesStats, useSelectedMeetingMinutes } from '@/hooks/use-meeting-minutes';
import { useReportData, toReportParams } from '@/hooks/use-report-data';
import { useDepartments } from '@/hooks/use-departments';
import { useDebounce } from '@/hooks/use-debounce';
import type { MeetingMinutes, MeetingMinutesFilters } from '@/types/meeting-minutes';
import { MeetingMinutesForm } from '@/components/meeting-minutes/meeting-minutes-form';
import { MeetingMinutesView } from '@/components/meeting-minutes/meeting-minutes-view';
import { MeetingMinutesOverallReport } from '@/components/meeting-minutes/meeting-minutes-overall-report';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

export default function MeetingMinutesPage() {
  // State
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedMOM, setSelectedMOM] = useState<MeetingMinutes | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; item: MeetingMinutes | null }>({
    open: false,
    item: null,
  });
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('meetingDateTime');
  const [sortOrder, setSortOrder] = useState<string>('desc');

  // Report dialog state
  const [reportDialogOpen, setReportDialogOpen] = useState(false);

  // Hooks
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const { data: departmentsData, isLoading: isLoadingDepartments } = useDepartments();
  const { user, isAuthenticated } = useAuthStore();

  // Create user context from auth store
  const userContext = user ? {
    id: user.id.toString(),
    name: user.name,
    email: user.email,
    department: user.department,
    role: (user.accessLevel === 'super_admin' || user.role === 'admin') ? 'admin' as const : 'user' as const,
    accessLevel: user.accessLevel,
  } : null;
  
  // Store hooks
  const { 
    meetingMinutes, 
    loading, 
    error, 
    pagination, 
    filters,
    fetchMeetingMinutes, 
    setFilters 
  } = useMeetingMinutesList();

  // The report covers every record the CURRENT FILTERS select, across all pages. It used to receive
  // `meetingMinutes`, which is the page on screen.
  const reportData = useReportData<any>('/api/meeting-minutes',
    () => toReportParams({ ...(filters as Record<string, unknown>), page: undefined, limit: undefined }),
    'meetingMinutes');
  
  const { 
    deleteMeetingMinutes,
    loading: actionLoading,
    error: actionError 
  } = useMeetingMinutesActions();
  
  const { 
    stats, 
    fetchStats,
    loading: statsLoading 
  } = useMeetingMinutesStats();

  const {
    selectedMeetingMinutes,
    isViewDialogOpen,
    setSelectedMeetingMinutes,
    setViewDialogOpen,
  } = useSelectedMeetingMinutes();

  // The query fetches on mount and refetches whenever `filters` changes, so this effect only has to
  // push the UI selections into the store. `setFilters` is the stable Zustand action; depending on
  // the query helpers here is what made this loop.
  useEffect(() => {
    setFilters({
      search: debouncedSearchTerm || undefined,
      status: statusFilter === 'all' ? undefined : statusFilter as any,
      department: (userContext?.role === 'admin' && departmentFilter !== 'all') ? departmentFilter : undefined,
      sortBy: sortBy as any,
      sortOrder: sortOrder as any,
      page: 1, // Reset to first page when filters change
    });
  }, [debouncedSearchTerm, statusFilter, departmentFilter, sortBy, sortOrder, setFilters]);

  // Handlers
  const handleCreateSuccess = () => {
    setIsCreateDialogOpen(false);
    toast.success('Meeting minutes created successfully!');
    fetchStats(); // Refresh stats
  };

  const handleEditSuccess = () => {
    setIsEditDialogOpen(false);
    setSelectedMOM(null);
    toast.success('Meeting minutes updated successfully!');
    fetchStats(); // Refresh stats
  };

  const handleView = (mom: MeetingMinutes) => {
    setSelectedMeetingMinutes(mom);
    setViewDialogOpen(true);
  };

  const handleEdit = (mom: MeetingMinutes) => {
    setSelectedMOM(mom);
    setIsEditDialogOpen(true);
  };

  const handleDelete = async (mom: MeetingMinutes) => {
    setDeleteConfirm({ open: true, item: mom });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm.item) return;

    try {
      await deleteMeetingMinutes(deleteConfirm.item.id);
      toast.success('Meeting minutes deleted successfully!');
      fetchStats(); // Refresh stats
    } catch (error) {
      toast.error('Failed to delete meeting minutes');
    } finally {
      setDeleteConfirm({ open: false, item: null });
    }
  };

  const handlePageChange = (newPage: number) => {
    // Setting the page IS the refetch — it is part of the query key.
    setFilters({ ...filters, page: newPage });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'published':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'draft':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'archived':
        return 'bg-gray-100 text-foreground border-border';
      default:
        return 'bg-gray-100 text-foreground border-border';
    }
  };

  const getActionItemsStatusSummary = (actionItems: any[]) => {
    const completed = actionItems.filter(item => item.status === 'completed').length;
    const total = actionItems.length;
    
    if (total === 0) return { text: 'No action items', color: 'text-muted-foreground' };
    if (completed === total) return { text: `${completed}/${total} completed`, color: 'text-green-600' };
    if (completed === 0) return { text: `${completed}/${total} completed`, color: 'text-red-700' };
    return { text: `${completed}/${total} completed`, color: 'text-yellow-600' };
  };

  // Safety check - redirect to login if not authenticated
  if (!isAuthenticated || !userContext) {
    return (
      <PageLayout>
        <PageContent>
          <div className="flex items-center justify-center py-8">
            <div className="text-center">
              <h2 className="text-lg font-semibold mb-2">Authentication Required</h2>
              <p className="text-muted-foreground">Please log in to access Meeting Minutes.</p>
            </div>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  // Loading state
  if (loading && meetingMinutes.length === 0) {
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
      {/* PageHeader was nested INSIDE the scrolling wrapper, so it scrolled away with the list.
          It has to be a direct child of PageLayout, as a sibling of PageContent. */}
      <PageHeader>
        <div className="flex mt-4 justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Meeting Minutes (MOM)</h1>
            <p className="text-muted-foreground">Manage and view meeting minutes across departments</p>
          </div>
        </div>
      </PageHeader>

      <PageContent>
      <div className="space-y-6">
        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="glass-card"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Meetings</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalMeetingMinutes}</div>
              </CardContent>
            </Card>

            <Card className="glass-card"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Published</CardTitle>
                <CheckCircle className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{stats.publishedMeetingMinutes}</div>
              </CardContent>
            </Card>

            <Card className="glass-card"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Drafts</CardTitle>
                <Clock3 className="h-4 w-4 text-yellow-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{stats.draftMeetingMinutes}</div>
              </CardContent>
            </Card>

            <Card className="glass-card"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Archived</CardTitle>
                <Archive className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-muted-foreground">{stats.archivedMeetingMinutes}</div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filters and Actions */}
        <Card className="glass-card"
        >
          <CardHeader>
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex-1">
                <FilterBar
                  search={searchTerm}
                  onSearchChange={setSearchTerm}
                  searchPlaceholder="Search meeting minutes..."
                  activeCount={[
                    searchTerm !== "",
                    statusFilter !== "all",
                    departmentFilter !== "all",
                  ].filter(Boolean).length}
                  onClear={() => { setSearchTerm(""); setStatusFilter("all"); setDepartmentFilter("all") }}
                  columns="md:grid-cols-2"
                >
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Status</Label>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="published">Published</SelectItem>
                        <SelectItem value="draft">Draft</SelectItem>
                        <SelectItem value="archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {userContext?.role === 'admin' && (
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Department</Label>
                      <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                        <SelectTrigger><SelectValue placeholder="Department" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Departments</SelectItem>
                          {departmentsData?.data?.departments?.map((dept) => (
                            <SelectItem key={dept.id} value={dept.name}>{dept.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </FilterBar>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  disabled={reportData.isLoading}
                  onClick={async () => {
                    const rows = await reportData.load()
                    if (!rows) {
                      toast.error('Could not load the report data. Please try again.')
                      return
                    }
                    setReportDialogOpen(true)
                  }}
                  className="flex items-center gap-2"
                >
                  <BarChart3 className="h-4 w-4" />
                  Generate Report
                </Button>
                <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="mr-2 h-4 w-4" />
                      New Meeting Minutes
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Create Meeting Minutes</DialogTitle>
                    </DialogHeader>
                    <MeetingMinutesForm
                      onSuccess={handleCreateSuccess}
                      onCancel={() => setIsCreateDialogOpen(false)}
                      userContext={userContext!}
                    />
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {/* Meeting Minutes Table */}
            <div className="glass-table overflow-x-auto rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Meeting Date</TableHead>
                    <TableHead>Created By</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action Items</TableHead>
                    <TableHead>Attendees</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-32">
                        <div className="flex items-center justify-center">
                          <LoadingSpinner />
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : meetingMinutes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-32 text-center">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <FileText className="h-8 w-8 text-gray-400" />
                          <p className="text-sm text-muted-foreground">
                            {debouncedSearchTerm ? 'No meeting minutes found matching your search.' : 'No meeting minutes found.'}
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    meetingMinutes.map((mom) => {
                      const actionItemsSummary = getActionItemsStatusSummary(mom.actionItems);
                      
                      return (
                        <TableRow key={mom.id} onClick={(e) => {e.preventDefault(); handleView(mom)}}>
                          <TableCell>
                            <div className="space-y-1">
                              <div className="font-medium cursor-pointer">{mom.title}</div>
                              <div className="text-sm text-muted-foreground truncate max-w-[200px]">
                                {mom.purpose}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Building2 className="h-4 w-4 text-muted-foreground" />
                              <span>{mom.department}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <div className="flex items-center space-x-2">
                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                <span>{formatDate(mom.meetingDateTime)}</span>
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {new Date(mom.meetingDateTime).toLocaleTimeString([], { 
                                  hour: '2-digit', 
                                  minute: '2-digit' 
                                })}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Users className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm">{mom.createdByName}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(getStatusColor(mom.status))}>
                              {mom.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <CheckCircle className={cn("h-4 w-4", actionItemsSummary.color)} />
                              <span className={cn("text-sm", actionItemsSummary.color)}>
                                {actionItemsSummary.text}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Users className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm">{mom.attendees.length}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleView(mom)}>
                                  <Eye className="mr-2 h-4 w-4" />
                                  View
                                </DropdownMenuItem>
                                {mom.canEdit && (
                                  <DropdownMenuItem onClick={(e) => {e.preventDefault(); handleEdit(mom)}}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    Edit
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                {mom.canDelete && (
                                  <DropdownMenuItem 
                                    onClick={(e) => {e.preventDefault(); handleDelete(mom)}}
                                    className="text-red-600"
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center flex-wrap gap-2 justify-between px-2 py-4">
                <div className="text-sm text-muted-foreground">
                  Showing {((pagination.currentPage - 1) * (filters.limit || 10)) + 1} to{' '}
                  {Math.min(pagination.currentPage * (filters.limit || 10), pagination.totalCount)} of{' '}
                  {pagination.totalCount} results
                </div>
                <div className="flex items-center flex-wrap gap-2 space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(pagination.currentPage - 1)}
                    disabled={!pagination.hasPrevious}
                  >
                    Previous
                  </Button>
                  <div className="flex items-center space-x-1">
                    {(() => {
                      // Calculate which page numbers to show
                      const maxPagesToShow = 5;
                      const totalPages = pagination.totalPages;
                      const currentPage = pagination.currentPage;
                      
                      // Calculate start and end page numbers
                      let startPage = Math.max(1, currentPage - Math.floor(maxPagesToShow / 2));
                      let endPage = Math.min(totalPages, startPage + maxPagesToShow - 1);
                      
                      // Adjust if we're near the end
                      if (endPage - startPage < maxPagesToShow - 1) {
                        startPage = Math.max(1, endPage - maxPagesToShow + 1);
                      }
                      
                      // Generate array of page numbers to display
                      const pagesToShow = [];
                      for (let i = startPage; i <= endPage; i++) {
                        pagesToShow.push(i);
                      }
                      
                      return pagesToShow.map((pageNum) => (
                        <Button
                          key={pageNum}
                          variant={pageNum === currentPage ? "default" : "outline"}
                          size="sm"
                          onClick={() => handlePageChange(pageNum)}
                        >
                          {pageNum}
                        </Button>
                      ));
                    })()}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(pagination.currentPage + 1)}
                    disabled={!pagination.hasNext}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Meeting Minutes</DialogTitle>
            </DialogHeader>
            {selectedMOM && (
              <MeetingMinutesForm
                meetingMinutes={selectedMOM}
                onSuccess={handleEditSuccess}
                onCancel={() => {
                  setIsEditDialogOpen(false);
                  setSelectedMOM(null);
                }}
                userContext={userContext!}
              />
            )}
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={deleteConfirm.open} onOpenChange={(open) => setDeleteConfirm({ ...deleteConfirm, open })}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete the meeting minutes 
                "{deleteConfirm.item?.title}" and remove all associated data.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                className="bg-red-600 hover:bg-red-700"
                disabled={actionLoading}
              >
                {actionLoading ? 'Deleting...' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Meeting Minutes View Dialog */}
        <MeetingMinutesView 
          isOpen={isViewDialogOpen}
          onClose={() => setViewDialogOpen(false)}
          meetingMinutes={selectedMeetingMinutes}
        />

        {/* Meeting Minutes Overall Report Dialog */}
        <MeetingMinutesOverallReport
          meetingMinutes={reportData.rows}
          isOpen={reportDialogOpen}
          onClose={() => setReportDialogOpen(false)}
        />
      </div>
      </PageContent>
    </PageLayout>
  );
}