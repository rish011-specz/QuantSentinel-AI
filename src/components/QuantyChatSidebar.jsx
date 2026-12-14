import React from 'react';
import { Button, Empty, Popconfirm, Tooltip, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';

const { Text } = Typography;

function formatChatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function QuantyChatSidebar({
  chats,
  activeChatId,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  isOpen,
  disabled,
}) {
  return (
    <aside
      className={`qs-quanty-chat-sidebar${isOpen ? ' qs-quanty-chat-sidebar--open' : ''}`}
      aria-label="Saved chats"
    >
      <div className="qs-quanty-chat-sidebar-heading">
        <Text strong>Chats</Text>
        <Tooltip title="New chat">
          <Button
            type="primary"
            shape="circle"
            icon={<PlusOutlined aria-hidden="true" />}
            aria-label="New chat"
            onClick={onNewChat}
            disabled={disabled}
          />
        </Tooltip>
      </div>

      <div className="qs-quanty-chat-sidebar-list" role="list">
        {chats.length === 0 ? (
          <Empty
            className="qs-quanty-chat-sidebar-empty"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No saved chats"
          />
        ) : chats.map((chat) => {
          const isActive = chat.id === activeChatId;
          return (
            <div className={`qs-quanty-chat-list-item${isActive ? ' qs-quanty-chat-list-item--active' : ''}`} key={chat.id} role="listitem">
              <Button
                type="text"
                className="qs-quanty-chat-list-select"
                aria-pressed={isActive}
                onClick={() => onSelectChat(chat.id)}
                disabled={disabled}
              >
                <span className="qs-quanty-chat-list-title">{chat.title}</span>
                <span className="qs-quanty-chat-list-date">{formatChatDate(chat.updatedAt)}</span>
              </Button>
              <Popconfirm
                title="Delete this chat?"
                description="This removes only this saved chat from this browser."
                okText="Delete"
                cancelText="Keep chat"
                onConfirm={() => onDeleteChat(chat.id)}
              >
                <Button
                  type="text"
                  danger
                  className="qs-quanty-chat-list-delete"
                  icon={<DeleteOutlined aria-hidden="true" />}
                  aria-label={`Delete chat: ${chat.title}`}
                  onClick={(event) => event.stopPropagation()}
                  disabled={disabled}
                />
              </Popconfirm>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
