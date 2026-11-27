import React from 'react';
import { Link } from 'react-router-dom';
import { HOME_MENU_PATH } from '../../utils/homeEntry';
import './Logo.css';

const Logo = () => {
    return (
        <Link to={HOME_MENU_PATH} className="logo">
            MUVS
        </Link>
    );
};

export default Logo;
