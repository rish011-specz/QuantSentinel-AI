import React from 'react';
import { Button } from 'antd';
import { BookOutlined } from '@ant-design/icons';

export default function EducationHelpButton({
  onNavigate,
  lesson,
  label = 'Learn more',
  size = 'small',
}) {
  return (
    <Button
      size={size}
      icon={<BookOutlined />}
      onClick={() => onNavigate?.('trading-academy', null, lesson)}
    >
      {label}
    </Button>
  );
}
