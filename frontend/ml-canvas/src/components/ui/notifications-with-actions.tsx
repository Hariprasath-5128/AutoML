'use client';

import * as React from 'react';
import { Bell, GripVertical, Trash2, Archive, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export interface NotificationActionItem {
  id: string;
  title: string;
  description: string;
  time: string;
}

export interface NotificationsWithActionsProps {
  items?: NotificationActionItem[] | undefined;
  placement?: 'top' | 'right' | 'bottom' | 'left' | undefined;
  onArchive?: ((id: string) => void) | undefined;
  onDelete?: ((id: string) => void) | undefined;
}

const defaultNotifications: NotificationActionItem[] = [
  {
    id: '1',
    title: 'Welcome',
    description: 'Thanks for checking out the notifications component.',
    time: 'just now',
  },
  {
    id: '2',
    title: 'System Update',
    description: 'Workspace updates will appear here.',
    time: '1h ago',
  },
  {
    id: '3',
    title: 'Reminder',
    description: 'Review your dataset cleaning steps before training.',
    time: '3h ago',
  },
];

export default function NotificationsWithActions({
  items = defaultNotifications,
  placement = 'bottom',
  onArchive,
  onDelete,
}: NotificationsWithActionsProps) {
  const [notifications, setNotifications] = React.useState<NotificationActionItem[]>(items);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const handleArchive = (id: string) => {
    onArchive?.(id);
    setActiveId(null);
  };

  const handleDelete = (id: string) => {
    onDelete?.(id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    setActiveId(null);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative inline-flex items-center justify-center rounded-full p-2 hover:bg-muted"
          aria-label={`Notifications${notifications.length > 0 ? ` (${notifications.length})` : ''}`}
        >
          <Bell className="h-5 w-5" />
          {notifications.length > 0 && (
            <Badge
              variant="default"
              className="absolute -top-1 -right-1 text-xs px-1.5 py-0"
            >
              {notifications.length}
            </Badge>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end" side={placement}>
        <Card className="max-h-80 overflow-y-auto rounded-lg border-none shadow-none">
          {notifications.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground text-center">
              No notifications
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between p-4 hover:bg-muted/50 transition overflow-hidden"
                  >
                    <motion.div
                      animate={{ x: isActive ? -36 : 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex-1 min-w-0"
                    >
                      <div className="flex justify-between items-center gap-2 mb-1">
                        <span className="font-medium text-sm truncate">{item.title}</span>
                        <span className="text-xs text-muted-foreground shrink-0">{item.time}</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                    </motion.div>

                    <div className="ml-2 flex items-center shrink-0">
                      {isActive ? (
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            className="p-1 rounded-md hover:bg-muted"
                            aria-label="Archive"
                            onClick={() => handleArchive(item.id)}
                          >
                            <Archive className="h-4 w-4 text-muted-foreground" />
                          </button>
                          <button
                            type="button"
                            className="p-1 rounded-md hover:bg-muted"
                            aria-label="Delete"
                            onClick={() => handleDelete(item.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </button>
                          <button
                            type="button"
                            className="p-1 rounded-md hover:bg-muted"
                            aria-label="Close actions"
                            onClick={() => setActiveId(null)}
                          >
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="p-1 rounded-md hover:bg-muted"
                          aria-label="Notification actions"
                          onClick={() => setActiveId(item.id)}
                        >
                          <GripVertical className="h-4 w-4 text-muted-foreground" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </PopoverContent>
    </Popover>
  );
}
