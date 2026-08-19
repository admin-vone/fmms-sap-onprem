'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { 
  Calendar, 
  Clock, 
  MapPin, 
  User, 
  Wrench, 
  AlertCircle, 
  CheckCircle,
  Building,
  Hash,
  FileText,
  Eye,
  X,
  ImageIcon,
  ZoomIn,
  Timer,
  Download
} from 'lucide-react';
import { formatDate, formatDateTime } from "@/lib/date-utils";
import type { DailyLogActivity } from '@/types/daily-log-activity';
import { formatDowntime, getDowntimeBadgeClasses, getDowntimeTypeBadgeClasses, getDowntimeTypeLabel } from '@/lib/downtime-utils';
import { generateIndividualReport } from './daily-log-activity-individual-report';

const statusColors = {
  'open': 'bg-red-100 text-red-800 border-red-200',
  'in-progress': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  'completed': 'bg-blue-100 text-blue-800 border-blue-200',
  'pending_verification': 'bg-orange-100 text-orange-800 border-orange-200',
  'verified': 'bg-green-100 text-green-800 border-green-200',
  'resolved': 'bg-green-100 text-green-800 border-green-200',
};

const priorityColors = {
  'low': 'bg-gray-100 text-foreground border-border',
  'medium': 'bg-blue-100 text-blue-800 border-blue-200',
  'high': 'bg-orange-100 text-orange-800 border-orange-200',
  'critical': 'bg-red-100 text-red-800 border-red-200',
};

interface DailyLogActivityViewProps {
  isOpen: boolean;
  onClose: () => void;
  activity: DailyLogActivity | null;
}

export function DailyLogActivityView({ isOpen, onClose, activity }: DailyLogActivityViewProps) {
  if (!activity) return null;

  const handleImageClick = (imageUrl: string) => {
    window.open(imageUrl, '_blank');
  };

  const handleGenerateReport = () => {
    generateIndividualReport({ activity });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-5 w-5" />
              Activity Log Details
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerateReport}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Report
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={onClose}
                className="h-6 w-6 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          {/* Header Info */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <Calendar className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <div className="font-semibold text-lg">
                        {formatDate(new Date(activity.date), 'EEE, MMM dd, yyyy')}
                      </div>
                      <div className="text-sm text-muted-foreground space-y-1">
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Start: {activity.startTime || activity.time}
                        </div>
                        {activity.endTime && (
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            End: {activity.endTime}
                          </div>
                        )}
                        {activity.downtime !== null && activity.downtime !== undefined ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1">
                              <Timer className="h-3 w-3" />
                              Downtime: 
                              <span className={`ml-1 px-2 py-1 rounded text-xs font-medium ${getDowntimeBadgeClasses(activity.downtime)}`}>
                                {formatDowntime(activity.downtime)}
                              </span>
                            </div>
                            {activity.downtimeType && (
                              <div className="flex items-center gap-1">
                                <span className="text-sm text-muted-foreground">Type:</span>
                                <span className={`px-2 py-1 rounded text-xs font-medium ${getDowntimeTypeBadgeClasses(activity.downtimeType)}`}>
                                  {getDowntimeTypeLabel(activity.downtimeType)}
                                </span>
                              </div>
                            )}
                          </div>
                        ) : activity.endTime ? (
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Timer className="h-3 w-3" />
                            Calculating downtime...
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Timer className="h-3 w-3" />
                            Activity in progress
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Hash className="h-4 w-4" />
                    <span>ID: {activity._id}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Badge 
                    variant="outline"
                    className={statusColors[activity.status]}
                  >
                    {activity.status.replace('-', ' ')}
                  </Badge>
                  <Badge 
                    variant="outline"
                    className={priorityColors[activity.priority]}
                  >
                    {activity.priority} priority
                  </Badge>
                  {activity.adminVerified && (
                    <Badge 
                      variant="outline"
                      className="bg-green-100 text-green-800 border-green-200"
                    >
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Verified by {activity.adminVerifiedByName || activity.verifiedByName || 'Admin'}
                    </Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Location & Asset Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  Location & Department
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Area</label>
                  <p className="text-base">{activity.area}</p>
                </div>
                <Separator />
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Department</label>
                  <div className="flex items-center gap-2 mt-1">
                    <Building className="h-4 w-4 text-muted-foreground" />
                    <p className="text-base">{activity.departmentName}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Wrench className="h-4 w-4" />
                  Asset Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Asset Name</label>
                  <p className="text-base font-medium">{activity.assetName}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Problem Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                Problem Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground">Nature of Problem</label>
                <div className="mt-2 p-3 bg-muted/50 rounded-md">
                  <p className="text-base">{activity.natureOfProblem}</p>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground">Comments / Solution</label>
                <div className="mt-2 p-3 bg-muted/50 rounded-md">
                  <p className="text-base">{activity.commentsOrSolution}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Personnel & Verification */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <User className="h-4 w-4" />
                Personnel & Verification
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Attended By</label>
                  <div className="mt-2">
                    {Array.isArray(activity.attendedByName) ? (
                      <div className="flex flex-wrap gap-2">
                        {activity.attendedByDetails && activity.attendedByDetails.length > 0 ? (
                          activity.attendedByDetails.map((attendee, index) => (
                            <Badge key={index} variant="secondary" className="flex items-center gap-1 px-3 py-1">
                              <User className="h-3 w-3" />
                              <span>{attendee.name}</span>
                              <span className="text-xs text-muted-foreground">({attendee.role})</span>
                            </Badge>
                          ))
                        ) : (
                          activity.attendedByName.map((name, index) => (
                            <Badge key={index} variant="secondary" className="flex items-center gap-1 px-3 py-1">
                              <User className="h-3 w-3" />
                              <span>{name}</span>
                            </Badge>
                          ))
                        )}
                      </div>
                    ) : (
                      <Badge variant="secondary" className="flex items-center gap-1 px-3 py-1 w-fit">
                        <User className="h-3 w-3" />
                        <span>{activity.attendedByName}</span>
                      </Badge>
                    )}
                  </div>
                </div>
                
                {(activity.adminVerifiedBy || activity.verifiedBy) && (activity.adminVerifiedByName || activity.verifiedByName) && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Verified By</label>
                    <div className="mt-2">
                      <Badge variant="outline" className="flex w-fit items-center gap-1 px-3 py-1 bg-green-50 text-green-800 border-green-200">
                        <CheckCircle className="h-3 w-3" />
                        <span>{activity.adminVerifiedByName || activity.verifiedByName}</span>
                      </Badge>
                      {activity.adminVerifiedAt && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Verified on {formatDateTime(new Date(activity.adminVerifiedAt))}
                        </p>
                      )}
                      {activity.adminNotes && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Notes: {activity.adminNotes}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Activity Images */}
          {activity.images && activity.images.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <ImageIcon className="h-4 w-4" />
                  Activity Images ({activity.images.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {activity.images.map((imageUrl, index) => (
                    <div 
                      key={index} 
                      className="relative group cursor-pointer"
                      onClick={() => handleImageClick(imageUrl)}
                    >
                      <div className="aspect-square border-2 border-dashed border-muted-foreground/25 rounded-lg overflow-hidden bg-muted/50 hover:bg-muted/70 transition-colors">
                        <img
                          src={imageUrl}
                          alt={`Activity image ${index + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                          <ZoomIn className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </div>
                      <p className="text-xs text-center text-muted-foreground mt-1">
                        Image {index + 1}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-sm text-muted-foreground mt-4">
                  Click on any image to view it in full size
                </p>
              </CardContent>
            </Card>
          )}

          {/* Audit Trail */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Audit Trail
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Created By</label>
                  <p className="text-base">{activity.createdByName}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(new Date(activity.createdAt))}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Last Updated</label>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(new Date(activity.updatedAt))}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </DialogContent>
    </Dialog>
  );
}