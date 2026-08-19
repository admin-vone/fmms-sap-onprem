"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ImageIcon, ZoomIn, Video, Play } from "lucide-react"
import type { Ticket } from "@/types/ticket"

interface TicketMediaCardsProps {
  ticket: Ticket
  isEditing: boolean
  handleImageClick: (imageUrl: string) => void
  handleVideoClick: (videoUrl: string) => void
}

export function TicketMediaCards({
  ticket,
  isEditing,
  handleImageClick,
  handleVideoClick,
}: TicketMediaCardsProps) {
  return (
    <>
            <Card className="shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <ImageIcon className="h-5 w-5 text-primary" />
                  Ticket Images ({ticket.images ? ticket.images.length : 0})
                </CardTitle>
                <CardDescription>
                  Visual documentation and attachments for this ticket
                </CardDescription>
              </CardHeader>
              <CardContent>
                {ticket.images && ticket.images.length > 0 ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {ticket.images.map((imageUrl, index) => (
                      <div 
                        key={index} 
                        className="relative group cursor-pointer"
                        onClick={() => handleImageClick(imageUrl)}
                      >
                        <div className="aspect-square border-2 border-dashed border-muted-foreground/25 rounded-lg overflow-hidden bg-muted/50 hover:bg-muted/70 transition-colors">
                          <img
                            src={imageUrl}
                            alt={`Ticket image ${index + 1}`}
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
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <ImageIcon className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No images attached to this ticket</p>
                    {isEditing && (
                      <p className="text-sm mt-2">You can add images using the form above</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Ticket Videos */}
            <Card className="shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Video className="h-5 w-5 text-primary" />
                  Ticket Videos ({ticket.videos ? ticket.videos.length : 0})
                </CardTitle>
                <CardDescription>
                  Video documentation and attachments for this ticket
                </CardDescription>
              </CardHeader>
              <CardContent>
                {ticket.videos && ticket.videos.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {ticket.videos.map((videoUrl, index) => (
                      <div 
                        key={index} 
                        className="relative group cursor-pointer"
                        onClick={() => handleVideoClick(videoUrl)}
                      >
                        <div className="aspect-video border-2 border-dashed border-muted-foreground/25 rounded-lg overflow-hidden bg-muted/50 hover:bg-muted/70 transition-colors flex items-center justify-center">
                          <div className="text-center">
                            <Play className="h-12 w-12 mx-auto mb-2 text-primary opacity-70 group-hover:opacity-100 transition-opacity" />
                            <p className="text-sm font-medium text-muted-foreground">Click to play video</p>
                          </div>
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                        </div>
                        <p className="text-xs text-center text-muted-foreground mt-1">
                          Video {index + 1}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Video className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No videos attached to this ticket</p>
                    {isEditing && (
                      <p className="text-sm mt-2">You can add videos using the form above</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
    </>
  )
}
